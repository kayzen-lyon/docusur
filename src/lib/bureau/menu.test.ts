import { afterEach, describe, expect, it, vi } from 'vitest';
import { contexteDe } from './menu';

const poser = (html: string) => {
  document.body.innerHTML = html;
  return document.body.querySelector<HTMLElement>('[data-cible]')!;
};

afterEach(() => { document.body.innerHTML = ''; });

describe('contexteDe', () => {
  it('reprend les boutons d’une ligne de fichier, sans répéter son nom', () => {
    const agir = vi.fn();
    const cible = poser(`<ul><li data-menu="rapport.pdf"><p data-cible>rapport.pdf</p>
      <button aria-label="Monter rapport.pdf (position 2 sur 3)"><svg></svg></button>
      <button disabled aria-label="Descendre rapport.pdf"></button>
      <button data-menu-danger aria-label="Retirer rapport.pdf"></button></li></ul>`);
    document.querySelectorAll('button')[2].addEventListener('click', agir);
    const contexte = contexteDe(cible);
    if (contexte.type !== 'zone') throw new Error(contexte.type);
    expect(contexte.nom).toBe('rapport.pdf');
    expect(contexte.actions.map((a) => [a.libelle, a.danger])).toEqual([['Monter', false], ['Retirer', true]]);
    contexte.actions[1].agir();
    expect(agir).toHaveBeenCalledOnce();
  });

  it('ne propose pas de copier un mot de passe', () => {
    expect(contexteDe(poser('<input data-cible type="password" value="x">'))).toMatchObject({ type: 'champ', copiable: false });
    expect(contexteDe(poser('<input data-cible readonly value="x">'))).toMatchObject({ type: 'champ', modifiable: false });
    expect(contexteDe(poser('<input data-cible type="checkbox">'))).toEqual({ type: 'page' });
  });

  it('distingue les liens de l’application de ceux du web', () => {
    expect(contexteDe(poser('<a href="/outils"><b data-cible>x</b></a>'))).toMatchObject({ type: 'lien', interne: true });
    expect(contexteDe(poser('<a href="https://exemple.fr/"><b data-cible>x</b></a>'))).toMatchObject({ type: 'lien', interne: false });
    expect(contexteDe(poser('<a href="blob:x"><b data-cible>x</b></a>'))).toEqual({ type: 'page' });
  });

  it('donne ses propres commandes à la barre de titre', () => {
    expect(contexteDe(poser('<div data-barre-titre><span data-cible></span></div>'))).toEqual({ type: 'barre' });
  });
});
