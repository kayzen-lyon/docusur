import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { FileText, Loader2 } from "lucide-react";
import { calculerTotaux, dateIso, euros, tauxLisible } from "@/lib/facture/calculs";
import { avertir, controler } from "@/lib/facture/controle";
import { lireEmetteur, retenirEmetteur } from "@/lib/facture/emetteur";
import { ESCOMPTE_DEFAUT, PENALITES_DEFAUT } from "@/lib/facture/mentions";
import { EMETTEUR_VIDE, LIGNE_VIDE, type Saisie } from "@/lib/facture/types";
import { ContexteFormulaire } from "./contexte";
import { Lignes, type LigneAvecCle } from "./Lignes";
import { Resultat, type DocumentCree } from "./Resultat";
import { SectionClient, SectionDocument, SectionEmetteur, SectionReglement, SectionTva } from "./Sections";

type Formulaire = Saisie & { lignes: LigneAvecCle[] };

const formulaireInitial = (): Formulaire => ({
  nature: "facture", facturX: false, numero: "", date: dateIso(), echeance: dateIso(30), dateOperation: dateIso(), bonCommande: "",
  operation: "services", regime: "tva", motifExoneration: "", tvaDebits: false, lieu: "", prixDevis: "",
  penalites: PENALITES_DEFAUT, escompte: ESCOMPTE_DEFAUT, paiement: "Virement bancaire", notes: "", logo: "",
  emetteur: lireEmetteur() ?? EMETTEUR_VIDE,
  client: { type: "pro", nom: "", adresse: "", siren: "", tva: "", livraison: "", electronique: "" },
  lignes: [{ ...LIGNE_VIDE, key: 0 }],
});

function Totaux({ saisie }: { saisie: Saisie }) {
  const { ht, tva, ttc } = calculerTotaux(saisie.lignes, saisie.regime);
  return (
    <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-y-1 text-sm text-muted-foreground [&>dd]:text-right">
      <dt>Total HT</dt><dd>{euros(ht)}</dd>
      {tva.map(({ taux, montant }) => [<dt key={`${taux}-t`}>TVA {tauxLisible(taux)}</dt>, <dd key={`${taux}-m`}>{euros(montant)}</dd>])}
      <dt className="text-base font-bold text-foreground">{saisie.regime === "tva" ? "Total TTC" : "Total à payer"}</dt>
      <dd className="text-base font-bold text-foreground">{euros(ttc)}</dd>
    </dl>
  );
}

// Création d'une facture ou d'un devis : un formulaire, des contrôles, un PDF
// fabriqué dans l'onglet. Rien n'est envoyé ; seules les coordonnées du
// vendeur peuvent être retenues, si la case est cochée.
export function FactureEditor({ onUsed }: { onUsed?: () => void }) {
  const [saisie, setSaisie] = useState(formulaireInitial);
  const [retenir, setRetenir] = useState(() => lireEmetteur() !== null);
  const [modifie, setModifie] = useState(false);
  const [soumis, setSoumis] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState("");
  const [cree, setCree] = useState<DocumentCree | null>(null);
  const prefixe = useId();

  const erreurs = soumis ? controler(saisie) : {};
  const nombreErreurs = Object.keys(erreurs).length;
  const modifier = (champs: Partial<Formulaire>) => {
    setModifie(true);
    setSaisie((avant) => ({ ...avant, ...champs }));
  };

  // Case cochée : chaque correction des coordonnées est retenue aussitôt.
  const { emetteur } = saisie;
  useEffect(() => {
    if (retenir && !retenirEmetteur(emetteur)) {
      setRetenir(false);
      setEchec("Ce navigateur refuse d'enregistrer vos coordonnées.");
    }
  }, [retenir, emetteur]);

  const changerRetenir = (choix: boolean) => {
    const efface = choix || retenirEmetteur(null);
    setRetenir(choix || !efface);
    setEchec(efface ? "" : "Ce navigateur refuse d'effacer vos coordonnées.");
  };

  // Prévient avant de fermer ou de recharger une saisie commencée.
  const aPerdre = modifie && !cree;
  useEffect(() => {
    if (!aPerdre) return;
    const prevenir = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [aPerdre]);

  // De retour du résultat, le clavier et le lecteur d'écran repartent du haut du formulaire.
  const formulaire = useRef<HTMLFormElement>(null);
  const retour = useRef(false);
  useEffect(() => {
    if (cree) retour.current = true;
    else if (retour.current) formulaire.current?.querySelector("h2")?.focus();
  }, [cree]);

  const creer = async (event: FormEvent) => {
    event.preventDefault();
    setSoumis(true);
    setEchec("");
    const [premiere] = Object.keys(controler(saisie));
    if (premiere) {
      document.getElementById(`${prefixe}-${premiere}`)?.focus();
      return;
    }
    setEnCours(true);
    try {
      const { creerPdf, nomDuFichier } = await import("@/lib/facture/rendu");
      const octets = await creerPdf(saisie);
      setCree({
        blob: new Blob([octets as BlobPart], { type: "application/pdf" }),
        nom: nomDuFichier(saisie),
        titre: saisie.nature === "facture" ? "Votre facture est prête" : "Votre devis est prêt",
        facturX: saisie.nature === "facture" && saisie.facturX,
      });
      onUsed?.();
    } catch (caught) {
      setEchec(caught instanceof Error ? caught.message : "Le PDF n'a pas pu être créé.");
    } finally {
      setEnCours(false);
    }
  };

  if (cree) return <Resultat document={cree} avis={avertir(saisie)} onRetour={() => setCree(null)} />;

  return (
    <ContexteFormulaire.Provider value={{ prefixe, erreurs }}>
      <form ref={formulaire} onSubmit={(event) => void creer(event)} noValidate className="space-y-4">
        <SectionDocument saisie={saisie} modifier={modifier} />
        <SectionEmetteur saisie={saisie} modifier={modifier} retenir={retenir} onRetenir={changerRetenir} />
        <SectionClient saisie={saisie} modifier={modifier} />
        <SectionTva saisie={saisie} modifier={modifier} />
        <Lignes lignes={saisie.lignes} avecTva={saisie.regime === "tva"} onChange={(lignes) => modifier({ lignes })} />
        <SectionReglement saisie={saisie} modifier={modifier} />
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <Totaux saisie={saisie} />
          {(nombreErreurs > 0 || echec) && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {echec || (nombreErreurs === 1 ? "Un champ est à corriger." : `${nombreErreurs} champs sont à corriger.`)}
            </p>
          )}
          <button type="submit" disabled={enCours} className="btn btn-md btn-primary w-full">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
            {enCours ? "Création du PDF…" : saisie.nature === "facture" ? "Créer la facture" : "Créer le devis"}
          </button>
        </div>
      </form>
    </ContexteFormulaire.Provider>
  );
}
