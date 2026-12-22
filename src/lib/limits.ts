// Limites techniques de DocuSûr : tout est traité dans le navigateur, et
// au-delà de ces tailles il manque de mémoire. Elles valent pour tout le monde :
// DocuSûr n'a pas d'offre propre. Les quotas et l'offre payante sont ceux du
// compte KAYZEN (KAYZEN Perso), communs à Studio AI, KleanPix et DocuSûr.

const MB = 1024 * 1024;

export interface PlanLimits {
  /** Taille maximale d'un fichier, en octets. */
  maxFileBytes: number;
  /** Taille cumulée maximale des fichiers d'une opération, en octets. */
  maxTotalBytes: number;
  /** Nombre maximal de fichiers par opération (le plafond propre à l'outil s'applique aussi). */
  maxFilesPerTask: number;
}

export const TECHNICAL_LIMITS: PlanLimits = {
  maxFileBytes: 300 * MB,
  maxTotalBytes: 600 * MB,
  maxFilesPerTask: 100,
};
