// Le drapeau de l'offre Premium sous une forme que le bundler évalue à la
// compilation : même variable et même comparaison que `isPremiumEnabled()`
// (plans.ts), mais sans chaînage optionnel, pour que Vite remplace
// l'expression par `true` ou `false` et retire du paquet le code de la
// branche inutilisée.
//
// À réserver aux modules chargés dès la première visite, où chaque kilo-octet
// compte (voir scripts/check-bundle.mjs). Partout ailleurs, et dans tout ce
// que Node importe (src/lib/seo), utiliser `isPremiumEnabled()`.

export const PREMIUM_BUILD: boolean = import.meta.env.VITE_PREMIUM_ENABLED === 'true';
