import { useEffect, useState } from "react";

type Sillage = { readonly refuse: boolean; refuser(): void; accepter(): void };
type Etat = "attente" | "absente" | "signal" | "acceptee" | "refusee";

const TEXTES: Record<Etat, string> = {
  attente: "Pour refuser sans ce bouton, écrivez-nous ou activez Global Privacy Control dans votre navigateur.",
  absente: "La mesure n’est pas chargée dans ce navigateur : cette visite n’est pas comptée.",
  signal: "Votre navigateur envoie le signal Global Privacy Control : vos visites ne sont pas mesurées.",
  acceptee: "Les statistiques sont acceptées par défaut dans ce navigateur.",
  refusee: "Vous avez refusé les statistiques dans ce navigateur : vos visites ne sont pas mesurées.",
};

const lireSillage = () => (window as Window & { sillage?: Sillage }).sillage;

function lireEtat(): Etat {
  const sillage = lireSillage();
  if (!sillage) return "absente";
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return "signal";
  return sillage.refuse ? "refusee" : "acceptee";
}

/** Refus des statistiques de fréquentation (Sillage, balise posée par Cloudflare sur le domaine). */
export function RefusStatistiques() {
  const [etat, setEtat] = useState<Etat>("attente");

  // La balise est chargée en différé : on attend la fin du chargement de la page.
  useEffect(() => {
    const afficher = () => setEtat(lireEtat());
    if (document.readyState === "complete") {
      afficher();
      return;
    }
    window.addEventListener("load", afficher);
    return () => window.removeEventListener("load", afficher);
  }, []);

  const basculer = () => {
    const sillage = lireSillage();
    if (!sillage) return;
    if (sillage.refuse) sillage.accepter();
    else sillage.refuser();
    setEtat(lireEtat());
  };

  return (
    <div className="space-y-3">
      <p role="status">{TEXTES[etat]}</p>
      {(etat === "acceptee" || etat === "refusee") && (
        <button
          type="button"
          onClick={basculer}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-current px-6 text-sm font-semibold"
        >
          {etat === "refusee" ? "Accepter de nouveau les statistiques" : "Refuser les statistiques"}
        </button>
      )}
    </div>
  );
}
