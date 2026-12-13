import { useId, useMemo, useRef, useState } from "react";
import { Download, FileDown, FileUp, Loader2, Upload } from "lucide-react";
import { downloadBlob, formatFileSize } from "@/lib/pdf/download";
import { checkFileSizes } from "@/lib/pdf/shared";
import {
  NO_FORM_MESSAGE, asChecked, fillForm, parseFormData, readFormFields, toJson, toXfdf,
  type FieldValue, type FormField, type FormValues,
} from "@/lib/pdf/form-fill";
import { usePremium } from "@/hooks/use-premium";
import { planBlockFor, type PlanBlock } from "@/lib/premium/limits";
import { UpgradeNotice } from "./premium/UpgradeNotice";

interface FormFillerProps {
  /** Appelé quand un PDF rempli a été produit (suivi des outils récemment utilisés). */
  onUsed?: () => void;
}

interface Result {
  blob: Blob;
  filled: number;
  skipped: string[];
}

const baseName = (file: File) => file.name.replace(/\.pdf$/i, "") || "formulaire";
const INPUT = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

// Remplir un formulaire PDF : les champs du fichier s'affichent en formulaire,
// on les remplit (ou on importe des données FDF, XFDF, JSON), puis on produit
// le PDF rempli, aplati ou non. Tout reste dans l'onglet.
export function FormFiller({ onUsed }: FormFillerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [values, setValues] = useState<FormValues>({});
  const [flatten, setFlatten] = useState(false);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [dropping, setDropping] = useState(false);
  const [planBlock, setPlanBlock] = useState<PlanBlock | null>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const dataInput = useRef<HTMLInputElement>(null);
  const idPrefix = useId();
  const premiumState = usePremium();
  const planState = useMemo(
    () => ({ enabled: premiumState.enabled, premium: premiumState.premium || premiumState.loading }),
    [premiumState.enabled, premiumState.premium, premiumState.loading],
  );

  const loadPdf = async (candidate: File | undefined) => {
    if (!candidate) return;
    setError("");
    setNotice("");
    setPlanBlock(null);
    if (!/\.pdf$/i.test(candidate.name) && candidate.type !== "application/pdf") {
      setError(`« ${candidate.name} » n'est pas un PDF.`);
      return;
    }
    const sizeError = checkFileSizes([candidate]);
    if (sizeError) { setError(sizeError); return; }
    const block = planBlockFor("remplir-formulaire", [candidate], planState);
    if (block) { setPlanBlock(block); return; }
    setLoading(true);
    try {
      const data = new Uint8Array(await candidate.arrayBuffer());
      const found = await readFormFields(data);
      if (!found.length) throw new Error(NO_FORM_MESSAGE);
      setFile(candidate);
      setBytes(data);
      setFields(found);
      setValues(Object.fromEntries(found.map((field) => [field.name, field.value])));
      setResult(null);
      setFilter("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ce PDF n'a pas pu être ouvert.");
    } finally {
      setLoading(false);
    }
  };

  const importData = async (candidate: File | undefined) => {
    if (!candidate) return;
    setError("");
    try {
      const imported = parseFormData(new Uint8Array(await candidate.arrayBuffer()), candidate.name);
      const known = new Map(fields.map((field) => [field.name, field]));
      const next = { ...values };
      let applied = 0;
      for (const [name, value] of Object.entries(imported)) {
        const field = known.get(name);
        if (!field || field.readOnly) continue;
        next[name] = field.kind === "checkbox" ? asChecked(value) : String(value);
        applied++;
      }
      setValues(next);
      const ignored = Object.keys(imported).length - applied;
      setNotice(`${applied} valeur(s) importée(s) depuis « ${candidate.name} »${ignored ? ` ; ${ignored} ignorée(s) (champ absent ou en lecture seule)` : ""}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Fichier de données illisible.");
    }
  };

  const editableValues = (): FormValues =>
    Object.fromEntries(fields.filter((field) => !field.readOnly).map((field) => [field.name, values[field.name] ?? ""]));

  const exportData = (format: "xfdf" | "json") => {
    if (!file) return;
    const data = format === "xfdf" ? toXfdf(editableValues(), file.name) : toJson(editableValues());
    const type = format === "xfdf" ? "application/vnd.adobe.xfdf" : "application/json";
    downloadBlob(new Blob([data], { type: `${type};charset=utf-8` }), `${baseName(file)}_donnees.${format}`);
  };

  const build = async () => {
    if (!bytes) return;
    setWorking(true);
    setError("");
    try {
      const filled = await fillForm(bytes, editableValues(), { flatten });
      setResult({ blob: new Blob([new Uint8Array(filled.bytes)], { type: "application/pdf" }), filled: filled.filled, skipped: filled.skipped });
      onUsed?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Le formulaire n'a pas pu être rempli.");
    } finally {
      setWorking(false);
    }
  };

  const setValue = (name: string, value: FieldValue) => setValues((current) => ({ ...current, [name]: value }));

  const errorBox = planBlock ? (
    <UpgradeNotice block={planBlock} emphasized />
  ) : error && (
    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
  );

  const hiddenInputs = (
    <>
      <input ref={pdfInput} type="file" accept=".pdf,application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(event) => { void loadPdf(event.target.files?.[0]); event.target.value = ""; }} />
      <input ref={dataInput} type="file" accept=".fdf,.xfdf,.xml,.json" className="sr-only" tabIndex={-1} aria-hidden="true"
        data-testid="form-data-input"
        onChange={(event) => { void importData(event.target.files?.[0]); event.target.value = ""; }} />
    </>
  );

  if (result && file) {
    return (
      <div className="fade-up space-y-5 rounded-2xl border border-emerald/30 bg-card p-6 text-center sm:p-8">
        <div role="status">
          <h2 className="text-xl">Formulaire rempli</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.filled} champ(s) rempli(s){flatten ? ", formulaire aplati" : ""} · {formatFileSize(result.blob.size)}
          </p>
          {result.skipped.length > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Non appliqué(s) : {result.skipped.join(", ")}.</p>
          )}
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => downloadBlob(result.blob, `${baseName(file)}_rempli.pdf`)} className="btn btn-md btn-primary">
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger
          </button>
          <button type="button" onClick={() => setResult(null)} className="btn btn-md btn-outline">
            Revenir au formulaire
          </button>
        </div>
      </div>
    );
  }

  if (!file || loading) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          disabled={loading}
          onClick={() => pdfInput.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setDropping(true); }}
          onDragLeave={() => setDropping(false)}
          onDrop={(event) => { event.preventDefault(); setDropping(false); void loadPdf(event.dataTransfer.files?.[0]); }}
          className={`flex w-full cursor-pointer flex-col items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-8 text-center transition-colors sm:p-10 ${
            dropping ? "border-primary bg-primary/5" : "border-border-strong/60 hover:border-primary"
          }`}
        >
          {loading ? (
            <Loader2 className="h-8 w-8 animate-spin text-trust-blue motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Upload className="h-8 w-8 text-primary" aria-hidden="true" />
          )}
          <span className="font-display text-lg font-bold text-navy" role={loading ? "status" : undefined}>
            {loading ? "Lecture du formulaire…" : "Déposez un formulaire PDF, ou cliquez pour le choisir"}
          </span>
          {!loading && <span className="text-sm text-muted-foreground">PDF à champs remplissables · le fichier reste dans votre navigateur</span>}
        </button>
        {hiddenInputs}
        {errorBox}
      </div>
    );
  }

  const needle = filter.trim().toLowerCase();
  const shown = needle ? fields.filter((field) => field.name.toLowerCase().includes(needle)) : fields;

  return (
    <div className="space-y-4">
      {hiddenInputs}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
        <p className="mr-auto text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{file.name}</span> · {fields.length} champ(s)
        </p>
        <button type="button" onClick={() => dataInput.current?.click()} className="btn btn-md btn-soft">
          <FileUp className="h-4 w-4" aria-hidden="true" /> Importer des données
        </button>
        <button type="button" onClick={() => exportData("xfdf")} className="btn btn-md btn-soft">
          <FileDown className="h-4 w-4" aria-hidden="true" /> XFDF
        </button>
        <button type="button" onClick={() => exportData("json")} className="btn btn-md btn-soft">
          <FileDown className="h-4 w-4" aria-hidden="true" /> JSON
        </button>
        <button type="button" onClick={() => pdfInput.current?.click()} className="btn btn-md btn-outline">
          Autre PDF
        </button>
      </div>
      {notice && <p role="status" className="rounded-xl border border-trust-blue/30 bg-trust-blue/5 px-4 py-3 text-sm text-foreground">{notice}</p>}
      {errorBox}

      {fields.length > 12 && (
        <label className="block">
          <span className="sr-only">Filtrer les champs</span>
          <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filtrer les champs par nom…" className={INPUT} />
        </label>
      )}

      <ul className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
        {shown.map((field, index) => {
          const id = `${idPrefix}-${index}`;
          const value = values[field.name];
          return (
            <li key={field.name}>
              {field.kind === "checkbox" ? (
                <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                  <input id={id} type="checkbox" checked={value === true} disabled={field.readOnly}
                    onChange={(event) => setValue(field.name, event.target.checked)} className="h-5 w-5 accent-primary" />
                  {field.name}
                </label>
              ) : (
                <>
                  <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                    {field.name}{field.readOnly && <span className="font-normal text-muted-foreground"> (lecture seule)</span>}
                  </label>
                  {field.kind === "text" && field.multiline ? (
                    <textarea id={id} rows={3} value={String(value ?? "")} disabled={field.readOnly} maxLength={field.maxLength}
                      onChange={(event) => setValue(field.name, event.target.value)} className={INPUT} />
                  ) : field.kind === "text" ? (
                    <input id={id} type="text" value={String(value ?? "")} disabled={field.readOnly} maxLength={field.maxLength}
                      onChange={(event) => setValue(field.name, event.target.value)} className={INPUT} />
                  ) : (
                    <select id={id} value={String(value ?? "")} disabled={field.readOnly}
                      onChange={(event) => setValue(field.name, event.target.value)} className={INPUT}>
                      <option value="">— Aucun —</option>
                      {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
                      {value && !(field.options ?? []).includes(String(value)) && <option value={String(value)}>{String(value)}</option>}
                    </select>
                  )}
                </>
              )}
            </li>
          );
        })}
        {shown.length === 0 && <li className="text-sm text-muted-foreground">Aucun champ ne correspond à « {filter} ».</li>}
      </ul>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
          <input type="checkbox" checked={flatten} onChange={(event) => setFlatten(event.target.checked)} className="h-5 w-5 accent-primary" />
          Aplatir : les champs ne seront plus modifiables
        </label>
        <button type="button" onClick={() => void build()} disabled={working} className="btn btn-md btn-primary">
          {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          Créer le PDF rempli
        </button>
      </div>
    </div>
  );
}
