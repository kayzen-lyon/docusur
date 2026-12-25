// Contenu du menu contextuel de l'application Windows, selon l'élément visé.

export type Champ = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

export interface ActionZone {
  libelle: string;
  /** Pictogramme repris du bouton d'origine. */
  icone: string | null;
  danger: boolean;
  agir: () => void;
}

export type Contexte =
  | { type: 'champ'; champ: Champ; selection: boolean; copiable: boolean; modifiable: boolean }
  | { type: 'texte'; texte: string }
  | { type: 'zone'; nom: string; actions: ActionZone[] }
  | { type: 'lien'; adresse: URL; interne: boolean; ouvrir: () => void }
  | { type: 'barre' }
  | { type: 'page' };

const SANS_TEXTE = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

function champDe(cible: Element): Champ | null {
  const champ = cible.closest<HTMLElement>('input, textarea, [contenteditable="true"], [contenteditable=""]');
  return champ instanceof HTMLInputElement && SANS_TEXTE.has(champ.type) ? null : champ;
}

function contexteChamp(champ: Champ): Contexte {
  if (champ instanceof HTMLInputElement || champ instanceof HTMLTextAreaElement) {
    // `null` pour les champs numériques ou e-mail : leur sélection est inconnue.
    const inconnue = champ.selectionStart === null;
    return {
      type: 'champ',
      champ,
      selection: inconnue || champ.selectionStart !== champ.selectionEnd,
      copiable: champ.type !== 'password',
      modifiable: !champ.readOnly && !champ.disabled,
    };
  }
  return { type: 'champ', champ, selection: !document.getSelection()?.isCollapsed, copiable: true, modifiable: true };
}

/** « Monter rapport.pdf (position 2 sur 3) » → « Monter ». */
function libelleDe(bouton: HTMLElement, nom: string): string {
  if (bouton.dataset.menuLabel) return bouton.dataset.menuLabel;
  const complet = bouton.getAttribute('aria-label') ?? bouton.textContent ?? '';
  return complet.replace(nom, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
}

/** Les actions d'une ligne sont celles de ses boutons : rien à tenir à jour en double. */
function contexteZone(zone: HTMLElement): Contexte | null {
  const nom = zone.dataset.menu ?? '';
  const actions = Array.from(zone.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    .map((bouton) => ({
      libelle: libelleDe(bouton, nom),
      icone: bouton.querySelector('svg')?.outerHTML ?? null,
      danger: bouton.dataset.menuDanger !== undefined,
      agir: () => bouton.click(),
    }))
    .filter((action) => action.libelle !== '');
  return actions.length > 0 ? { type: 'zone', nom, actions } : null;
}

function contexteLien(lien: HTMLAnchorElement): Contexte | null {
  if (!lien.href || lien.hasAttribute('download') || !/^(https?|mailto):$/.test(lien.protocol)) return null;
  return { type: 'lien', adresse: new URL(lien.href), interne: lien.origin === location.origin, ouvrir: () => lien.click() };
}

export function contexteDe(cible: Element): Contexte {
  if (cible.closest('[data-barre-titre]')) return { type: 'barre' };
  const champ = champDe(cible);
  if (champ) return contexteChamp(champ);

  const selection = document.getSelection();
  const texte = selection?.toString().trim() ?? '';
  // Le texte choisi ailleurs dans la page ne concerne pas l'élément visé.
  if (texte && selection?.containsNode(cible, true)) return { type: 'texte', texte };

  const zone = cible.closest<HTMLElement>('[data-menu]');
  const actions = zone && contexteZone(zone);
  if (actions) return actions;
  const lien = cible.closest('a');
  return (lien && contexteLien(lien)) ?? { type: 'page' };
}
