import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecipe } from '@/lib/automations/recipe';
import type { Recipe } from '@/lib/automations/types';
import { RecipeEditor } from './RecipeEditor';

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

function renderEditor(recipe: Recipe, onSave = vi.fn(), onCancel = vi.fn()) {
  act(() => {
    root.render(<RecipeEditor recipe={recipe} onSave={onSave} onCancel={onCancel} />);
  });
  return { onSave, onCancel };
}

function changeSelect(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  // cmdk (palette de sélection) a besoin de ces API que jsdom n'a pas.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  vi.unstubAllGlobals();
  act(() => root.unmount());
  container.remove();
});

describe('RecipeEditor', () => {
  it('« Ajouter une étape » après compresser ne propose pas jpg-pdf', () => {
    renderEditor(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    click(button('Ajouter une étape'));
    const items = Array.from(document.querySelectorAll('[cmdk-item]')).map((i) => text(i));
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => i.startsWith('JPG en PDF'))).toBe(false);
  });

  it('l\'étape proteger affiche « demandé au lancement » et aucun champ mot de passe', () => {
    renderEditor(withSteps('.pdf', { toolId: 'proteger', options: {} }));
    expect(text(container)).toMatch(/demandé au lancement/i);
    expect(container.querySelector('input[type="password"]')).toBeNull();
  });

  it('monter pdf-jpg avant compresser affiche l\'erreur de l\'étape et désactive Enregistrer', () => {
    renderEditor(withSteps('.pdf', { toolId: 'compresser', options: {} }, { toolId: 'pdf-jpg', options: { format: 'jpg' } }));
    expect(button('Enregistrer').disabled).toBe(false);
    click(button("Monter l'étape 2"));
    const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map(text);
    expect(alerts.some((a) => a.includes("n'accepte pas"))).toBe(true);
    expect(button('Enregistrer').disabled).toBe(true);
  });

  it('changer le format de pdf-jpg met à jour le brouillon et revalide les étapes suivantes', () => {
    const { onSave } = renderEditor(withSteps('.pdf', { toolId: 'pdf-jpg', options: { format: 'jpg' } }, { toolId: 'jpg-pdf', options: {} }));
    expect(button('Enregistrer').disabled).toBe(false);
    changeSelect(container.querySelector<HTMLSelectElement>('#opt-format')!, 'png');
    // jpg-pdf accepte .png comme .jpg : aucune erreur, et le nouveau format est bien celui enregistré.
    expect(container.querySelector('[role="alert"]')).toBeNull();
    click(button('Enregistrer'));
    expect((onSave.mock.calls[0][0] as Recipe).steps[0].options.format).toBe('png');
  });

  it('Enregistrer appelle onSave avec des options passées par storableOptions', () => {
    const recipe = withSteps('.pdf', { toolId: 'proteger', options: { password: 'secret', inconnue: 'x' } });
    const { onSave } = renderEditor(recipe);
    click(button('Enregistrer'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0] as Recipe;
    expect(JSON.stringify(saved)).not.toContain('secret');
    expect(saved.steps[0].options).not.toHaveProperty('inconnue');
  });

  it('le type de départ est verrouillé dès qu\'une étape existe', () => {
    renderEditor(withSteps('.pdf', { toolId: 'compresser', options: {} }));
    expect(container.querySelector<HTMLSelectElement>('#recipe-input')!.disabled).toBe(true);
  });

  it('le nom vide désactive Enregistrer', () => {
    renderEditor({ ...withSteps('.pdf', { toolId: 'compresser', options: {} }), name: '   ' });
    expect(button('Enregistrer').disabled).toBe(true);
  });
});
