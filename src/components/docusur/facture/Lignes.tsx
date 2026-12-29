import { useContext, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { euros, tauxLisible, totalLigne } from "@/lib/facture/calculs";
import { LIGNE_VIDE, TAUX_TVA, type Ligne } from "@/lib/facture/types";
import { Champ, Section } from "./champs";
import { ContexteFormulaire } from "./contexte";

export type LigneAvecCle = Ligne & { key: number };

const CHOIX_TAUX = [...TAUX_TVA, "0"].map((valeur) => ({ valeur, libelle: tauxLisible(valeur) }));

interface LignesProps {
  lignes: LigneAvecCle[];
  avecTva: boolean;
  onChange: (lignes: LigneAvecCle[]) => void;
}

/** Produits et prestations : la nouvelle ligne reprend le taux de TVA de la précédente. */
export function Lignes({ lignes, avecTva, onChange }: LignesProps) {
  const { prefixe, erreurs } = useContext(ContexteFormulaire);
  const modifier = (index: number, champs: Partial<Ligne>) =>
    onChange(lignes.map((ligne, position) => (position === index ? { ...ligne, ...champs } : ligne)));
  const ajouter = () => onChange([...lignes, {
    ...LIGNE_VIDE, taux: lignes.at(-1)?.taux ?? LIGNE_VIDE.taux, key: Math.max(-1, ...lignes.map(({ key }) => key)) + 1,
  }]);

  const boutonAjouter = useRef<HTMLButtonElement>(null);
  const supprimer = (cle: number) => {
    onChange(lignes.filter(({ key }) => key !== cle));
    boutonAjouter.current?.focus(); // Le bouton cliqué disparaît : le clavier reste dans la section.
  };

  return (
    <Section titre="Produits et prestations">
      <ol className="space-y-4">
        {lignes.map((ligne, index) => {
          const total = totalLigne(ligne);
          return (
            <li key={ligne.key} className="grid grid-cols-2 gap-3 border-b border-border pb-4 sm:grid-cols-12" aria-label={`Ligne ${index + 1}`}>
              <Champ cle={`lignes.${index}.designation`} libelle="Désignation" lignes={2} valeur={ligne.designation} className="col-span-2 sm:col-span-12"
                onChange={(designation) => modifier(index, { designation })} />
              <Champ cle={`lignes.${index}.quantite`} libelle="Quantité" inputMode="decimal" valeur={ligne.quantite} className="sm:col-span-2"
                onChange={(quantite) => modifier(index, { quantite })} />
              <Champ cle={`lignes.${index}.unite`} libelle="Unité" placeholder="h, m², jour" valeur={ligne.unite} className="sm:col-span-2"
                onChange={(unite) => modifier(index, { unite })} />
              <Champ cle={`lignes.${index}.prix`} libelle="Prix unitaire HT (€)" inputMode="decimal" placeholder="0,00" valeur={ligne.prix}
                className={avecTva ? "sm:col-span-3" : "col-span-2 sm:col-span-5"} onChange={(prix) => modifier(index, { prix })} />
              {avecTva && (
                <Champ cle={`lignes.${index}.taux`} libelle="TVA" choix={CHOIX_TAUX} valeur={ligne.taux} className="sm:col-span-2"
                  onChange={(taux) => modifier(index, { taux })} />
              )}
              <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-3 sm:justify-end sm:self-start sm:pt-6">
                <p className="text-sm font-semibold text-foreground"><span className="sr-only">Total HT de la ligne : </span>{total === null ? "—" : euros(total)}</p>
                <button type="button" disabled={lignes.length === 1} onClick={() => supprimer(ligne.key)}
                  aria-label={`Supprimer la ligne ${index + 1}`} title="Supprimer"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {erreurs.lignes && <p id={`${prefixe}-lignes`} tabIndex={-1} className="text-sm text-destructive">{erreurs.lignes}</p>}
      <button ref={boutonAjouter} type="button" onClick={ajouter} className="btn btn-md btn-outline"><Plus className="h-4 w-4" aria-hidden="true" /> Ajouter une ligne</button>
      <p className="text-xs text-muted-foreground">Pour une remise, ajoutez une ligne avec un prix négatif.</p>
    </Section>
  );
}
