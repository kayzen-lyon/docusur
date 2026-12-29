// Écriture XML minimale : des éléments imbriqués, texte et attributs échappés.

export type Noeud = string | null | undefined | false | Noeud[];

const ENTITES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Échappe le texte et retire les caractères de contrôle, interdits en XML. */
export function echapper(texte: string): string {
  // eslint-disable-next-line no-control-regex
  return texte.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (signe) => ENTITES[signe]);
}

const assembler = (noeud: Noeud): string => (Array.isArray(noeud) ? noeud.map(assembler).join('') : noeud || '');

/** Élément contenant d'autres éléments ; vide, il n'est pas écrit. */
export function bloc(nom: string, ...enfants: Noeud[]): string {
  const contenu = assembler(enfants);
  return contenu && `<${nom}>${contenu}</${nom}>`;
}

/** Élément contenant du texte ; vide, il n'est pas écrit. */
export function valeur(nom: string, texte: string, attributs: Record<string, string> = {}): string {
  const contenu = echapper(texte.trim());
  const liste = Object.entries(attributs).map(([cle, attribut]) => ` ${cle}="${echapper(attribut)}"`).join('');
  return contenu && `<${nom}${liste}>${contenu}</${nom}>`;
}
