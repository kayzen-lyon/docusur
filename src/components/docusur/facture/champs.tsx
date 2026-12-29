import { useContext, type ReactNode } from "react";
import { ContexteFormulaire } from "./contexte";

const SAISIE =
  "w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive";

interface ChampProps {
  /** Adresse du champ dans la saisie : « client.nom ». Relie le champ à son erreur. */
  cle: string;
  libelle: string;
  valeur: string;
  onChange: (valeur: string) => void;
  type?: "text" | "date" | "email" | "tel";
  inputMode?: "decimal" | "numeric";
  aide?: string;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  /** Nombre de lignes : le champ devient une zone de texte. */
  lignes?: number;
  choix?: { valeur: string; libelle: string }[];
  facultatif?: boolean;
  className?: string;
}

export function Champ({ cle, libelle, valeur, onChange, type = "text", aide, lignes, choix, facultatif, className, ...reste }: ChampProps) {
  const { prefixe, erreurs } = useContext(ContexteFormulaire);
  const id = `${prefixe}-${cle}`;
  const erreur = erreurs[cle];
  const commun = {
    id,
    value: valeur,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    "aria-invalid": Boolean(erreur),
    "aria-describedby": [aide && `${id}-aide`, erreur && `${id}-erreur`].filter(Boolean).join(" ") || undefined,
    className: SAISIE,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold text-foreground">
        {libelle}{facultatif && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </label>
      {choix ? (
        <select {...commun}>{choix.map((option) => <option key={option.valeur} value={option.valeur}>{option.libelle}</option>)}</select>
      ) : lignes ? (
        <textarea {...commun} {...reste} rows={lignes} />
      ) : (
        <input {...commun} {...reste} type={type} />
      )}
      {aide && <p id={`${id}-aide`} className="mt-1 text-xs text-muted-foreground">{aide}</p>}
      {erreur && <p id={`${id}-erreur`} className="mt-1 text-sm text-destructive">{erreur}</p>}
    </div>
  );
}

export function Case({ libelle, coche, onChange, aide }: { libelle: string; coche: boolean; onChange: (coche: boolean) => void; aide?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1 text-sm text-foreground">
      <input type="checkbox" checked={coche} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
      <span>{libelle}{aide && <span className="block text-xs text-muted-foreground">{aide}</span>}</span>
    </label>
  );
}

export function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <h2 tabIndex={-1} className="text-lg focus:outline-none">{titre}</h2>
      {children}
    </section>
  );
}
