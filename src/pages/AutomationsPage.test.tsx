import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecipe } from '@/lib/automations/recipe';
import { STORAGE_KEY } from '@/lib/automations/storage';
import type { Recipe } from '@/lib/automations/types';


import AutomationsPage from './AutomationsPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function recipe(name: string, lastUsedAt: number): Recipe {
  return { ...createRecipe(name, '.pdf', lastUsedAt), steps: [{ toolId: 'compresser', options: {} }] };
}

function seed(recipes: Recipe[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, recipes }));
}

function renderPage() {
  act(() => {
    root.render(
      <MemoryRouter>
        <AutomationsPage />
      </MemoryRouter>,
    );
  });
}

const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ');
const buttons = (scope: ParentNode = document.body) => Array.from(scope.querySelectorAll('button'));
function button(name: string | RegExp, scope: ParentNode = document.body): HTMLButtonElement {
  const found = buttons(scope).find((b) => {
    const label = b.getAttribute('aria-label') ?? text(b);
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(name)}`);
  return found;
}
const click = (el: HTMLElement) => act(() => el.click());
function item(name: string): HTMLElement {
  const found = Array.from(document.querySelectorAll<HTMLElement>('li[aria-label]')).find((li) => li.getAttribute('aria-label') === name);
  if (!found) throw new Error(`Recette introuvable : ${name}`);
  return found;
}

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('AutomationsPage', () => {
  it('sans recette : titre, trois modèles et bouton de création', () => {
    renderPage();
    expect(container.querySelector('h1')?.textContent).toBe('Automatisations');
    const page = text(container);
    expect(page).toContain('Préparer pour envoi');
    expect(page).toContain('Dossier numéroté');
    expect(page).toContain('Anonymiser un document');
    expect(button('Nouvelle automatisation')).toBeTruthy();
  });

  it('plusieurs recettes : toutes peuvent être lancées et modifiées, sans plafond propre à DocuSûr', () => {
    seed([recipe('Récente', 2000), recipe('Ancienne', 1000)]);
    renderPage();
    for (const name of ['Ancienne', 'Récente']) {
      const card = item(name);
      expect(text(card)).not.toContain('Réservé');
      expect(button(/Lancer/, card).disabled).toBe(false);
      expect(button(/Modifier/, card).disabled).toBe(false);
    }
  });

  it("stockage corrompu : affiche l'avertissement", () => {
    localStorage.setItem(STORAGE_KEY, '{pas du json');
    renderPage();
    expect(text(container.querySelector('[role="alert"]')!)).toContain('illisibles');
  });

  it('« Copier dans mes automatisations » enregistre le modèle', () => {
    renderPage();
    click(button(/Copier dans mes automatisations/));
    expect(item('Préparer pour envoi')).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Préparer pour envoi');
  });

  it('suppression avec confirmation', () => {
    seed([recipe('À supprimer', 1000)]);
    renderPage();
    click(button(/Supprimer/, item('À supprimer')));
    expect(item('À supprimer')).toBeTruthy();
    click(button('Supprimer définitivement'));
    expect(document.querySelector('li[aria-label="À supprimer"]')).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain('À supprimer');
  });

  it('« Utiliser » ouvre le lanceur sans rien enregistrer', () => {
    renderPage();
    click(button(/Utiliser/));
    expect(container.querySelector('h1')?.textContent).toBe('Préparer pour envoi');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    click(button('Retour'));
    expect(container.querySelector('h1')?.textContent).toBe('Automatisations');
  });

  it('« Nouvelle automatisation » ouvre l\'éditeur sans enregistrer', () => {
    renderPage();
    click(button('Nouvelle automatisation'));
    expect(container.querySelector('h1')?.textContent).toBe("Nouvelle automatisation");
    expect(container.querySelector<HTMLInputElement>('#recipe-name')!.value).toBe('Nouvelle automatisation');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    click(button('Annuler'));
    expect(container.querySelector('h1')?.textContent).toBe('Automatisations');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("« Modifier » puis « Enregistrer » enregistre et revient à la liste avec une confirmation", () => {
    seed([recipe('À modifier', 1000)]);
    renderPage();
    click(button(/Modifier/, item('À modifier')));
    click(button('Enregistrer'));
    expect(container.querySelector('h1')?.textContent).toBe('Automatisations');
    expect(text(container)).toContain('a été enregistrée');
  });

  it("enregistrement refusé : l'erreur reste dans l'éditeur", () => {
    seed([recipe('À modifier', 1000)]);
    renderPage();
    click(button(/Modifier/, item('À modifier')));
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    click(button('Enregistrer'));
    spy.mockRestore();
    expect(container.querySelector('h1')?.textContent).toBe("Modifier l'automatisation");
    expect(text(container)).toContain("Impossible d'enregistrer");
  });

  it('échec d\'enregistrement : l\'erreur est affichée, pas de confirmation', () => {
    renderPage();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    click(button(/Copier dans mes automatisations/));
    spy.mockRestore();
    const page = text(container);
    expect(page).toContain("Impossible d'enregistrer");
    expect(page).not.toContain('a été ajoutée');
    expect(container.querySelector('li[aria-label="Préparer pour envoi"]')).toBeNull();
  });

  it('suit l\'événement storage d\'un autre onglet', () => {
    renderPage();
    seed([recipe('Venue d\'ailleurs', 1000)]);
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
    });
    expect(item("Venue d'ailleurs")).toBeTruthy();
  });

  it('recette invalide : Lancer désactivé avec la raison visible', () => {
    seed([{ ...createRecipe('Vide', '.pdf', 1000), steps: [] }]);
    renderPage();
    const launch = button(/Lancer/, item('Vide'));
    expect(launch.disabled).toBe(true);
    expect(document.getElementById(launch.getAttribute('aria-describedby') ?? '')?.textContent).toContain('Ajoutez au moins une étape.');
  });

  describe('import', () => {
    it('fichier illisible : message en français, entrée réinitialisée', async () => {
      renderPage();
      const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [{ text: () => Promise.reject(new Error('boom')) }], configurable: true });
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(text(container.querySelector('[role="alert"]')!)).toContain("n'a pas pu être lu");
    });

    function pick(content: string) {
      const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [{ text: () => Promise.resolve(content) }], configurable: true });
      return act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }

    it('réussi : enregistre et confirme', async () => {
      renderPage();
      const doc = JSON.stringify({ version: 1, recipes: [recipe('Importée', 1)] });
      await pick(doc);
      expect(item('Importée')).toBeTruthy();
      expect(text(container)).toContain('1 automatisation importée.');
      expect(localStorage.getItem(STORAGE_KEY)).toContain('Importée');
    });

    it('invalide : affiche le message et n\'enregistre rien', async () => {
      renderPage();
      await pick('pas du json');
      expect(text(container.querySelector('[role="alert"]')!)).toContain("n'est pas un fichier d'automatisations DocuSûr valide");
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });

  describe('sauvegarde vers un autre appareil', () => {
    it('« Tout exporter » est désactivé sans automatisation', () => {
      renderPage();
      expect(button('Tout exporter').disabled).toBe(true);
    });

    it('« Tout exporter » télécharge un fichier daté et le confirme', async () => {
      const created: Blob[] = [];
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = vi.fn((blob: Blob) => { created.push(blob); return 'blob:test'; }) as typeof URL.createObjectURL;
      URL.revokeObjectURL = vi.fn();
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      try {
        seed([recipe('Une', 5), recipe('Deux', 6)]);
        renderPage();
        click(button('Tout exporter'));
        expect(text(container)).toMatch(/2 automatisations sauvegardées dans « docusur-automatisations-\d{4}-\d{2}-\d{2}\.json »/);
        expect(created).toHaveLength(1);
        const saved = JSON.parse(await created[0]!.text()) as { recipes: Recipe[] };
        expect(saved.recipes.map((r) => r.name)).toEqual(['Une', 'Deux']);
      } finally {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        clickSpy.mockRestore();
      }
    });

    it('importer la sauvegarde : ajoute les nouvelles, ne duplique pas les présentes', async () => {
      const present = recipe('Présente', 5);
      seed([present]);
      renderPage();
      const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
      const backup = JSON.stringify({ version: 1, recipes: [present, recipe('Nouvelle A', 7), recipe('Nouvelle B', 8)] });
      Object.defineProperty(input, 'files', { value: [{ text: () => Promise.resolve(backup) }], configurable: true });
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(text(container)).toContain('2 automatisations importées, 1 déjà présente.');
      expect(item('Nouvelle A')).toBeTruthy();
      expect(document.querySelectorAll('li[aria-label="Présente"]')).toHaveLength(1);
    });
  });

  describe('stockage illisible', () => {
    const RAW = '{pas du json';

    it('refuse toute écriture et conserve les données', () => {
      localStorage.setItem(STORAGE_KEY, RAW);
      renderPage();
      click(button(/Copier dans mes automatisations/));
      expect(text(container)).toContain('rien ne sera modifié');
      click(button('Nouvelle automatisation'));
      expect(container.querySelector('h1')?.textContent).toBe('Automatisations');
      expect(localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    });

    it('« Repartir de zéro » efface après confirmation et rend l\'écriture possible', () => {
      localStorage.setItem(STORAGE_KEY, RAW);
      renderPage();
      click(button('Repartir de zéro'));
      expect(localStorage.getItem(STORAGE_KEY)).toBe(RAW);
      click(button('Effacer et repartir de zéro'));
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(container.querySelector('[role="alert"]')).toBeNull();
      click(button(/Copier dans mes automatisations/));
      expect(item('Préparer pour envoi')).toBeTruthy();
    });
  });
});
