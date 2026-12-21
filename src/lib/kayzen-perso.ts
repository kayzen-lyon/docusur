/**
 * Pont vers public/kayzen-perso.js (offre KAYZEN Perso, commune à Studio AI, KleanPix et DocuSûr).
 *
 * Quotas : 5 traitements par jour sans compte, 20 avec un compte KAYZEN gratuit ; KAYZEN Perso
 * (2,99 €/mois) sans quota. Les outils tournent dans le navigateur : le quota est indicatif
 * (compté par compte.kayzen-lyon.com, non vérifiable côté serveur). Script absent ou service
 * indisponible : le traitement part comme avant.
 */
interface KayzenPersoApi {
  essai(action: string, nombre?: number): Promise<boolean>;
}

export async function essaiKayzen(action: string): Promise<boolean> {
  if (typeof window === "undefined") return true;
  const api = (window as unknown as { KayzenPerso?: KayzenPersoApi }).KayzenPerso;
  if (!api || typeof api.essai !== "function") return true;
  try {
    return await api.essai(action);
  } catch {
    return true;
  }
}

/** Erreur levée quand le quota gratuit du jour est atteint (la fenêtre d'offre est déjà affichée). */
export class QuotaKayzenError extends Error {
  constructor() {
    super("Quota gratuit du jour atteint : créez un compte KAYZEN ou passez à KAYZEN Perso.");
    this.name = "QuotaKayzenError";
  }
}

/** Lot de `nombre` fichiers traités séparément : chacun compte dans le quota gratuit. */
export async function essaiKayzenLot(action: string, nombre: number): Promise<boolean> {
  if (typeof window === "undefined") return true;
  const api = (window as unknown as { KayzenPerso?: KayzenPersoApi }).KayzenPerso;
  if (!api || typeof api.essai !== "function") return true;
  try {
    return await api.essai(action, Math.max(1, nombre));
  } catch {
    return true;
  }
}
