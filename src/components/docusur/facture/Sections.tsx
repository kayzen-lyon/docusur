import { useId, useState } from "react";
import { preparerLogo } from "@/lib/facture/logo";
import { motifExige } from "@/lib/facture/mentions";
import type { Client, Emetteur, RegimeTva, Saisie } from "@/lib/facture/types";
import { Case, Champ, Section } from "./champs";

const AIDE_ADRESSE = "Terminez par le code postal et la ville : 69001 Lyon.";
const factureX = (saisie: Saisie) => saisie.nature === "facture" && saisie.facturX;

interface SectionProps {
  saisie: Saisie;
  modifier: (champs: Partial<Saisie>) => void;
}

const GRILLE = "grid gap-4 sm:grid-cols-2";

export function SectionDocument({ saisie, modifier }: SectionProps) {
  const facture = saisie.nature === "facture";
  const nom = useId();
  return (
    <Section titre="Le document">
      <fieldset className="flex flex-wrap gap-3">
        <legend className="sr-only">Type de document</legend>
        {(["facture", "devis"] as const).map((nature) => (
          <label key={nature} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border-strong/60 px-4 text-sm font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary/5">
            <input type="radio" name={nom} checked={saisie.nature === nature} onChange={() => modifier({ nature })} className="h-4 w-4 accent-primary" />
            {nature === "facture" ? "Facture" : "Devis"}
          </label>
        ))}
      </fieldset>
      {facture && (
        <Case libelle="Facture électronique (Factur-X)" coche={saisie.facturX} onChange={(facturX) => modifier({ facturX })}
          aide="Le PDF contient aussi les données lues par les logiciels de comptabilité. Pour un client professionnel en France. Il reste à l'envoyer par une plateforme agréée." />
      )}
      <div className={GRILLE}>
        <Champ cle="numero" libelle="Numéro" placeholder={facture ? "F-2026-001" : "D-2026-001"} valeur={saisie.numero} onChange={(numero) => modifier({ numero })}
          aide={facture ? "Les factures se suivent sans trou ni doublon." : undefined} />
        <Champ cle="date" libelle="Date du document" type="date" valeur={saisie.date} onChange={(date) => modifier({ date })} />
        <Champ cle="echeance" libelle={facture ? "À payer au plus tard le" : "Valable jusqu'au"} type="date" valeur={saisie.echeance} onChange={(echeance) => modifier({ echeance })} />
        {facture ? (
          <>
            <Champ cle="dateOperation" libelle="Date de la vente ou de fin de prestation" type="date" valeur={saisie.dateOperation} onChange={(dateOperation) => modifier({ dateOperation })} />
            <Champ cle="bonCommande" libelle="Numéro du bon de commande" facultatif valeur={saisie.bonCommande} onChange={(bonCommande) => modifier({ bonCommande })}
              aide="Obligatoire si le client en a établi un." />
          </>
        ) : (
          <>
            <Champ cle="lieu" libelle="Lieu d'exécution" facultatif valeur={saisie.lieu} onChange={(lieu) => modifier({ lieu })} />
            <Champ cle="prixDevis" libelle="Prix du devis" facultatif placeholder="50 € TTC" aide="Laissez vide si le devis est gratuit." valeur={saisie.prixDevis} onChange={(prixDevis) => modifier({ prixDevis })} />
          </>
        )}
      </div>
    </Section>
  );
}

function Logo({ saisie, modifier }: SectionProps) {
  const id = useId();
  const [erreur, setErreur] = useState("");
  const choisir = async (fichier: File | undefined) => {
    if (!fichier) return;
    setErreur("");
    try {
      modifier({ logo: await preparerLogo(fichier) });
    } catch (caught) {
      setErreur(caught instanceof Error ? caught.message : "Cette image n'a pas pu être lue.");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input id={id} type="file" accept="image/png,image/jpeg,image/webp" className="peer sr-only"
        onChange={(event) => { void choisir(event.target.files?.[0]); event.target.value = ""; }} />
      <label htmlFor={id} className="btn btn-md btn-outline cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-ring">{saisie.logo ? "Changer le logo" : "Ajouter un logo"}</label>
      {saisie.logo && (
        <>
          <img src={saisie.logo} alt="Votre logo" className="h-11 max-w-40 object-contain" />
          <button type="button" onClick={() => modifier({ logo: "" })} className="btn btn-md btn-soft">Retirer</button>
        </>
      )}
      {erreur && <p role="alert" className="basis-full text-sm text-destructive">{erreur}</p>}
    </div>
  );
}

export function SectionEmetteur({ saisie, modifier, retenir, onRetenir }: SectionProps & { retenir: boolean; onRetenir: (retenir: boolean) => void }) {
  const { emetteur } = saisie;
  const changer = (champs: Partial<Emetteur>) => modifier({ emetteur: { ...emetteur, ...champs } });
  const societe = emetteur.statut === "societe";
  return (
    <Section titre="Vous">
      <div className={GRILLE}>
        <Champ cle="emetteur.statut" libelle="Statut" valeur={emetteur.statut} onChange={(statut) => changer({ statut: statut as Emetteur["statut"] })}
          choix={[{ valeur: "ei", libelle: "Entrepreneur individuel ou micro-entrepreneur" }, { valeur: "societe", libelle: "Société" }]} />
        <Champ cle="emetteur.nom" libelle={societe ? "Nom de la société" : "Prénom et nom"} maxLength={120} valeur={emetteur.nom} onChange={(nom) => changer({ nom })} autoComplete={societe ? "organization" : "name"}
          aide={societe ? undefined : "La mention « EI » est ajoutée."} />
        {societe && <Champ cle="emetteur.forme" libelle="Forme juridique et capital" maxLength={120} placeholder="SAS au capital de 1 000 €" valeur={emetteur.forme} onChange={(forme) => changer({ forme })} />}
        <Champ cle="emetteur.adresse" libelle={societe ? "Adresse du siège" : "Adresse"} lignes={3} valeur={emetteur.adresse} onChange={(adresse) => changer({ adresse })} autoComplete="street-address" aide={factureX(saisie) ? AIDE_ADRESSE : undefined} />
        <div className="space-y-2">
          {(!emetteur.immatriculationEnCours || factureX(saisie)) && <Champ cle="emetteur.siren" libelle="SIREN ou SIRET" inputMode="numeric" valeur={emetteur.siren} onChange={(siren) => changer({ siren })} />}
          <Case libelle="Immatriculation en cours" coche={emetteur.immatriculationEnCours} onChange={(immatriculationEnCours) => changer({ immatriculationEnCours })} />
        </div>
        <Champ cle="emetteur.tva" libelle="Numéro de TVA" placeholder="FR12345678901" valeur={emetteur.tva} onChange={(tva) => changer({ tva })} aide={factureX(saisie) ? "Obligatoire si vous facturez la TVA." : "Obligatoire au-dessus de 150 € HT si vous facturez la TVA."} />
        <Champ cle="emetteur.email" libelle="E-mail" type="email" facultatif valeur={emetteur.email} onChange={(email) => changer({ email })} autoComplete="email" />
        <Champ cle="emetteur.telephone" libelle="Téléphone" type="tel" facultatif valeur={emetteur.telephone} onChange={(telephone) => changer({ telephone })} autoComplete="tel" />
        <Champ cle="emetteur.assurance" libelle="Assurance professionnelle" lignes={2} facultatif valeur={emetteur.assurance} onChange={(assurance) => changer({ assurance })}
          aide="Obligatoire pour les artisans : contrat, assureur, zone couverte." />
        <Champ cle="emetteur.iban" libelle="IBAN" facultatif valeur={emetteur.iban} onChange={(iban) => changer({ iban })} aide="Imprimé pour le règlement par virement." />
      </div>
      <Logo saisie={saisie} modifier={modifier} />
      <Case libelle="Retenir mes coordonnées sur cet appareil" coche={retenir} onChange={onRetenir}
        aide="Cette section seulement, IBAN compris et sans le logo. Décochez pour les effacer. À éviter sur un ordinateur partagé." />
    </Section>
  );
}

export function SectionClient({ saisie, modifier }: SectionProps) {
  const { client } = saisie;
  const changer = (champs: Partial<Client>) => modifier({ client: { ...client, ...champs } });
  const pro = client.type === "pro";
  return (
    <Section titre="Votre client">
      <div className={GRILLE}>
        <Champ cle="client.type" libelle="Type de client" valeur={client.type} onChange={(type) => changer({ type: type as Client["type"] })}
          choix={[{ valeur: "pro", libelle: "Professionnel" }, { valeur: "particulier", libelle: "Particulier" }]} />
        <Champ cle="client.nom" libelle={pro ? "Nom de l'entreprise" : "Prénom et nom"} valeur={client.nom} onChange={(nom) => changer({ nom })} />
        <Champ cle="client.adresse" libelle="Adresse du client" lignes={3} valeur={client.adresse} onChange={(adresse) => changer({ adresse })} aide={factureX(saisie) ? AIDE_ADRESSE : undefined} />
        {saisie.nature === "facture" && (
          <Champ cle="client.livraison" libelle="Adresse de livraison" lignes={3} facultatif valeur={client.livraison} onChange={(livraison) => changer({ livraison })} aide="Si elle diffère de l'adresse du client." />
        )}
        {pro && (
          <>
            <Champ cle="client.siren" libelle="SIREN du client" inputMode="numeric" facultatif={!factureX(saisie)} valeur={client.siren} onChange={(siren) => changer({ siren })} />
            <Champ cle="client.tva" libelle="Numéro de TVA du client" valeur={client.tva} facultatif={saisie.regime !== "autoliquidation"} onChange={(tva) => changer({ tva })} />
            {factureX(saisie) && (
              <Champ cle="client.electronique" libelle="Adresse de facturation électronique" facultatif placeholder="732829320_COMPTA" valeur={client.electronique} onChange={(electronique) => changer({ electronique })}
                aide="À remplir si votre client vous en a donné une. Sinon, son SIREN est utilisé." />
            )}
          </>
        )}
      </div>
    </Section>
  );
}

const REGIMES: { valeur: RegimeTva; libelle: string }[] = [
  { valeur: "tva", libelle: "TVA facturée" },
  { valeur: "franchise", libelle: "Franchise en base (pas de TVA)" },
  { valeur: "autoliquidation", libelle: "Autoliquidation (TVA due par le client)" },
  { valeur: "exoneration", libelle: "Autre exonération" },
];

export function SectionTva({ saisie, modifier }: SectionProps) {
  return (
    <Section titre="TVA et nature de l'opération">
      <div className={GRILLE}>
        <Champ cle="regime" libelle="Régime de TVA" choix={REGIMES} valeur={saisie.regime} onChange={(regime) => modifier({ regime: regime as RegimeTva })} />
        <Champ cle="operation" libelle="Vous facturez" valeur={saisie.operation} onChange={(operation) => modifier({ operation: operation as Saisie["operation"] })}
          choix={[{ valeur: "services", libelle: "Des services" }, { valeur: "biens", libelle: "Des biens" }, { valeur: "mixte", libelle: "Des biens et des services" }]} />
        {motifExige(saisie) && (
          <Champ cle="motifExoneration" libelle="Texte de l'exonération" aide="Imprimé pour justifier l'absence de TVA." placeholder="Exonération de TVA, art. 261 du CGI" valeur={saisie.motifExoneration} onChange={(motifExoneration) => modifier({ motifExoneration })} />
        )}
      </div>
      {saisie.regime === "tva" && saisie.nature === "facture" && (
        <Case libelle="J'ai opté pour le paiement de la TVA d'après les débits" coche={saisie.tvaDebits} onChange={(tvaDebits) => modifier({ tvaDebits })} />
      )}
    </Section>
  );
}

export function SectionReglement({ saisie, modifier }: SectionProps) {
  return (
    <Section titre="Règlement et notes">
      <div className={GRILLE}>
        <Champ cle="paiement" libelle="Moyen ou conditions de paiement" lignes={2} facultatif valeur={saisie.paiement} onChange={(paiement) => modifier({ paiement })} />
        <Champ cle="notes" libelle="Notes" lignes={2} facultatif valeur={saisie.notes} onChange={(notes) => modifier({ notes })} />
        {saisie.nature === "facture" && (
          <>
            <Champ cle="penalites" libelle="Taux des pénalités de retard" valeur={saisie.penalites} onChange={(penalites) => modifier({ penalites })} />
            <Champ cle="escompte" libelle="Escompte" valeur={saisie.escompte} onChange={(escompte) => modifier({ escompte })} />
          </>
        )}
      </div>
    </Section>
  );
}
