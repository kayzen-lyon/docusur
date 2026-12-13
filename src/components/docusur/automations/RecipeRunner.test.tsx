import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecipe } from '@/lib/automations/recipe';
import type { RunReport } from '@/lib/automations/runner';
import type { Recipe } from '@/lib/automations/types';

const premium = vi.hoisted(() => ({ state: { enabled: true, premium: false, loading: false } }));
vi.mock('@/hooks/use-premium', () => ({ usePremium: () => premium.state }));

import { RecipeRunner } from './RecipeRunner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');
function button(name: string | RegExp): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll('button')).find((b) => {
    const label = b.getAttribute('aria-label') ?? text(b);
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(name)}`);
  return found;
}
const click = (el: HTMLElement) => act(() => el.click());

function withSteps(input: string, ...steps: Recipe['steps']): Recipe {
  return { ...createRecipe('Test', input), steps };
}
const pdf = (name: string) => new File(['x'], name, { type: 'application/pdf' });
const done = (...names: string[]): RunReport['outcomes'][number] => ({
  source: 'src',
  files: names.map((n) => ({ filename: n, blob: new Blob(['x']) })),
  notes: [],
});

function render(recipe: Recipe, run = vi.fn(), locked = false, onDone = vi.fn(), onBack = vi.fn()) {
  act(() => {
    root.render(
      <MemoryRouter>
        <RecipeRunner recipe={recipe} locked={locked} run={run} onDone={onDone} onBack={onBack} />
      </MemoryRouter>,
    );
  });
  return { run, onDone, onBack };
}

async function addFiles(...files: File[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function launch() {
  await act(async () => {
    button('Lancer').click();
  });
}

beforeEach(() => {
  premium.state = { enabled: true, premium: false, loading: false };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('RecipeRunner', () => {
  it('le choix du mode n’apparaît que si la 1re étape accepte plusieurs fichiers', () => {
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    expect(document.body.textContent).not.toContain('Comment traiter les fichiers ?');
    act(() => root.unmount());
    root = createRoot(container);
    render(withSteps('.pdf', { toolId: 'fusionner', options: {} }));
    expect(document.body.textContent).toContain('Comment traiter les fichiers ?');
    const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios).toHaveLength(2);
    expect(radios[1].checked).toBe(true);
    expect(radios[0].disabled).toBe(true);
    expect(document.body.textContent).toContain('Chaque fichier séparément');
    expect(document.body.textContent).toContain('Tous les fichiers ensemble');
  });

  it('lance en mode choisi avec les fichiers', async () => {
    const run = vi.fn().mockResolvedValue({ outcomes: [done('a.pdf')], cancelled: false });
    const recipe = withSteps('.pdf', { toolId: 'fusionner', options: {} });
    render(recipe, run);
    await addFiles(pdf('a.pdf'), pdf('b.pdf'));
    await launch();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toBe(recipe);
    expect(run.mock.calls[0][1].map((f: File) => f.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(run.mock.calls[0][2]).toBe('together');
  });

  it('regroupe les champs sensibles et bloque « Lancer » tant qu’un requis est vide', async () => {
    const run = vi.fn().mockResolvedValue({ outcomes: [done('a.pdf')], cancelled: false });
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }, { toolId: 'proteger', options: {} }), run);
    expect(document.body.textContent).toContain('Informations demandées au lancement');
    expect(document.body.textContent).toContain('Étape 2 · Protéger PDF · Mot de passe d\'ouverture');
    await addFiles(pdf('a.pdf'));
    expect(button('Lancer').disabled).toBe(true);
    typeInto(container.querySelector<HTMLInputElement>('input[type="password"]')!, 'secret');
    expect(button('Lancer').disabled).toBe(false);
    await launch();
    expect(run.mock.calls[0][3]).toEqual({ 1: { password: 'secret' } });
  });

  it('efface les secrets après l’exécution', async () => {
    const run = vi.fn().mockResolvedValue({ outcomes: [done('a.pdf')], cancelled: false });
    render(withSteps('.pdf', { toolId: 'proteger', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    typeInto(container.querySelector<HTMLInputElement>('input[type="password"]')!, 'secret');
    await launch();
    click(button(/Recommencer|Traiter d.autres|Nouveau/));
    expect(container.querySelector<HTMLInputElement>('input[type="password"]')!.value).toBe('');
  });

  it('offre gratuite : la zone annonce le plafond de 3 fichiers de l’automatisation', async () => {
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    await addFiles(pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf'), pdf('d.pdf'));
    expect(document.body.textContent).toContain('jusqu\'à 3 fichiers');
    expect(document.body.textContent).not.toContain('jusqu\'à 10 fichiers');
  });

  it('une recette verrouillée ne peut pas être lancée', async () => {
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }), vi.fn(), true);
    await addFiles(pdf('a.pdf'));
    expect(document.body.textContent).toContain('Automatisation réservée à Premium');
    expect(button('Lancer').disabled).toBe(true);
  });

  it('rapport avec un échec : fichiers réussis et message en français', async () => {
    const run = vi.fn().mockResolvedValue({
      outcomes: [
        done('a.pdf'),
        { source: 'b.pdf', failure: { stepIndex: 1, toolId: 'compresser', message: 'Fichier illisible.' } },
      ],
      cancelled: false,
    } satisfies RunReport);
    const { onDone } = render(withSteps('.pdf', { toolId: 'proteger', options: { password: '' } }, { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('a.pdf'), pdf('b.pdf'));
    typeInto(container.querySelector<HTMLInputElement>('input[type="password"]')!, 'x');
    await launch();
    expect(document.body.textContent).toContain("1 fichier sur 2 n'a pas pu être traité : « b.pdf », étape 2 (Compresser PDF) : Fichier illisible.");
    expect(document.body.textContent).toContain('a.pdf');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('tout a échoué : erreur, pas de résultat, pas de onDone', async () => {
    const run = vi.fn().mockResolvedValue({
      outcomes: [{ source: 'b.pdf', failure: { stepIndex: 0, toolId: 'compresser', message: 'Illisible.' } }],
      cancelled: false,
    } satisfies RunReport);
    const { onDone } = render(withSteps('.pdf', { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('b.pdf'));
    await launch();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("« b.pdf », étape 1 (Compresser PDF) : Illisible.");
    expect(onDone).not.toHaveBeenCalled();
  });

  it('après une exécution réussie, onDone reçoit l’id de la recette', async () => {
    const run = vi.fn().mockResolvedValue({ outcomes: [done('a.pdf')], cancelled: false });
    const recipe = withSteps('.pdf', { toolId: 'compresser', options: {} });
    const { onDone } = render(recipe, run);
    await addFiles(pdf('a.pdf'));
    await launch();
    expect(onDone).toHaveBeenCalledWith(recipe.id);
  });

  it('annulation : retour au formulaire avec un avis, signal interrompu', async () => {
    let signal: AbortSignal | undefined;
    let resolve!: (r: RunReport) => void;
    const run = vi.fn((_r, _f, _m, _s, opts) => {
      signal = opts.signal;
      return new Promise<RunReport>((res) => { resolve = res; });
    });
    const { onDone } = render(withSteps('.pdf', { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    await launch();
    click(button(/Abandonner/));
    await act(async () => resolve({ outcomes: [], cancelled: true }));
    expect(signal?.aborted).toBe(true);
    expect(document.body.textContent).toContain('Traitement annulé.');
    expect(button('Lancer')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('interrompt le traitement au démontage', async () => {
    let signal: AbortSignal | undefined;
    const run = vi.fn((_r, _f, _m, _s, opts) => {
      signal = opts.signal;
      return new Promise<RunReport>(() => {});
    });
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    await launch();
    act(() => root.unmount());
    root = createRoot(container);
    expect(signal?.aborted).toBe(true);
  });

  it('« Retour » appelle onBack', () => {
    const { onBack } = render(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    click(button('Retour'));
    expect(onBack).toHaveBeenCalled();
  });

  it('mode « ensemble » par défaut pour une 1re étape multiple, « séparément » désactivé si minFiles > 1', async () => {
    const run = vi.fn().mockResolvedValue({ outcomes: [done('a.pdf')], cancelled: false });
    render(withSteps('.pdf', { toolId: 'fusionner', options: {} }), run);
    await addFiles(pdf('a.pdf'), pdf('b.pdf'));
    await launch();
    expect(run.mock.calls[0][2]).toBe('together');
  });

  it('mode « séparément » reste possible quand minFiles vaut 1 (jpg-pdf)', () => {
    render(withSteps('.jpg', { toolId: 'jpg-pdf', options: {} }));
    const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0].disabled).toBe(false);
    expect(radios[1].checked).toBe(true);
  });

  it('affiche les notes des étapes avec le résultat', async () => {
    const run = vi.fn().mockResolvedValue({
      outcomes: [{ source: 'a.pdf', files: [{ filename: 'a.pdf', blob: new Blob(['x']) }], notes: ['Étape 1 (Compresser PDF) : Aucune donnée trouvée.'] }],
      cancelled: false,
    } satisfies RunReport);
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    await launch();
    expect(document.body.textContent).toContain('Étape 1 (Compresser PDF) : Aucune donnée trouvée.');
  });

  it('refuse de lancer une recette invalide, avec le message', async () => {
    const run = vi.fn();
    render(withSteps('.pdf', { toolId: 'signature-manuscrite', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    expect(button('Lancer').disabled).toBe(true);
    expect(document.body.textContent).toContain("Cet outil n'est pas utilisable dans une recette.");
    expect(run).not.toHaveBeenCalled();
  });

  it('licence en cours de chargement : « Lancer » désactivé', async () => {
    premium.state = { enabled: true, premium: false, loading: true };
    render(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    await addFiles(pdf('a.pdf'));
    expect(button('Lancer').disabled).toBe(true);
    premium.state = { enabled: true, premium: false, loading: false };
  });

  it('explique pourquoi « Lancer » est désactivé (aria-describedby)', async () => {
    render(withSteps('.pdf', { toolId: 'proteger', options: {} }));
    const reason = () => document.getElementById(button('Lancer').getAttribute('aria-describedby') ?? '')?.textContent;
    expect(reason()).toBe('Ajoutez au moins un fichier.');
    await addFiles(pdf('a.pdf'));
    expect(reason()).toBe('Renseignez les informations demandées.');
  });

  it('onDone n’est pas appelé si le lanceur est démonté pendant le traitement', async () => {
    let resolve!: (r: RunReport) => void;
    const run = vi.fn(() => new Promise<RunReport>((res) => { resolve = res; }));
    const { onDone } = render(withSteps('.pdf', { toolId: 'compresser', options: {} }), run);
    await addFiles(pdf('a.pdf'));
    await launch();
    act(() => root.unmount());
    root = createRoot(container);
    await act(async () => resolve({ outcomes: [done('a.pdf')], cancelled: false }));
    expect(onDone).not.toHaveBeenCalled();
  });
});
