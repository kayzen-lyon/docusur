import { useSyncExternalStore } from "react";
import {
  getPremiumServerSnapshot,
  getPremiumSnapshot,
  subscribePremium,
  type PremiumSnapshot,
} from "@/lib/premium/store";

/**
 * État de l'offre Premium sur cet appareil : offre activée ?, licence valide ?,
 * formule, date de fin du droit d'usage, vérification en cours.
 * Tenu à jour entre composants et entre onglets. Drapeau absent : l'état est
 * constant (`enabled: false`) et rien n'est lu ni appelé.
 */
export function usePremium(): PremiumSnapshot {
  return useSyncExternalStore(subscribePremium, getPremiumSnapshot, getPremiumServerSnapshot);
}
