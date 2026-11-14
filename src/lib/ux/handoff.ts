// Passage d'un résultat à un autre outil (« Continuer avec un autre outil »).
//
// Les fichiers restent dans une variable de ce module, donc dans la mémoire
// de l'onglet. Ils ne passent volontairement PAS par l'état du routeur :
// `history.pushState` sérialise son état, que le navigateur peut écrire sur
// disque pour restaurer la session. Rien n'est persisté ici, et le relais
// disparaît dès qu'il est consommé, à la navigation suivante ou au rechargement.

interface Handoff {
  toolId: string;
  files: File[];
}

let pending: Handoff | null = null;

export function setHandoff(toolId: string, files: File[]) {
  pending = files.length > 0 ? { toolId, files: [...files] } : null;
}

/** Fichiers destinés à cet outil, sans les consommer (sûr en double rendu). */
export function peekHandoff(toolId: string | undefined): File[] {
  return pending && toolId && pending.toolId === toolId ? [...pending.files] : [];
}

/** À appeler une fois l'outil destinataire monté : libère les références. */
export function clearHandoff() {
  pending = null;
}
