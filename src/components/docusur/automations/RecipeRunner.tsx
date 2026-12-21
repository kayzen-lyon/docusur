import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { essaiKayzenLot } from "@/lib/kayzen-perso";
import { FileUploadZone } from "@/components/docusur/FileUploadZone";
import { ProcessingView } from "@/components/docusur/ProcessingView";
import { ToolOptions } from "@/components/docusur/ToolOptions";
import { tools } from "@/constants/tools";
import { usePremium } from "@/hooks/use-premium";
import { recipeRunBlock } from "@/lib/automations/limits";
import { sensitiveFields, validateRecipe } from "@/lib/automations/recipe";
import { runRecipe, type FileOutcome, type RunProgress } from "@/lib/automations/runner";
import type { Recipe, RunMode, Secrets } from "@/lib/automations/types";
import type { ProcessedFile, ProcessedResult, ToolConfig, ToolOption } from "@/lib/pdf/types";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { isFreePlan } from "@/lib/premium/limits";
import { AUTOMATION_LIMITS } from "@/lib/premium/plans";

interface RecipeRunnerProps {
  recipe: Recipe;
  locked: boolean;
  /** Appelé après une exécution ayant produit au moins un fichier. */
  onDone: (id: string) => void;
  onBack: () => void;
  /** Moteur d'exécution, remplaçable dans les tests. */
  run?: typeof runRecipe;
}

type Phase = "ready" | "running" | "finished";

const toolName = (toolId: string) => tools.find((t) => t.id === toolId)?.name ?? toolId;
const stripFinalPeriod = (message: string) => message.trim().replace(/\.+$/, "");

/** Résumé en français des fichiers qui n'ont pas pu être traités, ou `null`. */
function failureSummary(outcomes: FileOutcome[], mode: RunMode): string | null {
  const failures = outcomes.flatMap((outcome) => ("failure" in outcome ? [{ source: outcome.source, ...outcome.failure }] : []));
  if (failures.length === 0) return null;
  const details = failures.map((f) => {
    const step = `étape ${f.stepIndex + 1} (${toolName(f.toolId)}) : ${stripFinalPeriod(f.message)}`;
    return mode === "together" ? step : `« ${f.source} », ${step}`;
  });
  if (mode === "together") return `Le lot de fichiers n'a pas pu être traité : ${details[0]}.`;
  const total = outcomes.length;
  const head =
    failures.length === 1
      ? `1 fichier sur ${total} n'a pas pu être traité`
      : `${failures.length} fichiers sur ${total} n'ont pas pu être traités`;
  return `${head} : ${details.join(" ; ")}.`;
}

/** Notes des étapes (messages des outils), à afficher avec le résultat. */
function stepNotes(outcomes: FileOutcome[], mode: RunMode): string[] {
  const labelled = outcomes.length > 1 && mode === "separate";
  return outcomes.flatMap((outcome) =>
    "files" in outcome ? outcome.notes.map((note) => (labelled ? `« ${outcome.source} », ${note.charAt(0).toLowerCase()}${note.slice(1)}` : note)) : [],
  );
}

export function RecipeRunner({ recipe, locked, onDone, onBack, run = runRecipe }: RecipeRunnerProps) {
  const { enabled, premium, loading } = usePremium();
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<RunMode>(() =>
    toolConfigs[recipe.steps[0]?.toolId ?? ""]?.multiple === true ? "together" : "separate",
  );
  const [secrets, setSecrets] = useState<Secrets>({});
  const [phase, setPhase] = useState<Phase>("ready");
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [result, setResult] = useState<ProcessedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inputFiles, setInputFiles] = useState<File[]>([]);
  const controller = useRef<AbortController | null>(null);
  const runId = useRef(0);
  const reasonId = useId();

  // Interrompt un traitement en cours quand le lanceur disparaît ; son rapport sera ignoré.
  useEffect(
    () => () => {
      runId.current++;
      controller.current?.abort();
    },
    [],
  );

  const firstConfig = toolConfigs[recipe.steps[0]?.toolId ?? ""];
  const canChooseMode = firstConfig?.multiple === true;
  const separateImpossible = (firstConfig?.minFiles ?? 1) > 1;
  const effectiveMode: RunMode = !canChooseMode ? "separate" : separateImpossible ? "together" : mode;
  const issues = useMemo(() => validateRecipe(recipe), [recipe]);
  const invalid = issues.length > 0;
  const fields = useMemo(() => sensitiveFields(recipe), [recipe]);
  // Un ToolOptions par étape, chaque champ intitulé « Étape N · outil · libellé ».
  const stepsWithFields = useMemo(() => {
    const byStep = new Map<number, ToolOption[]>();
    for (const { stepIndex, option } of fields) {
      const label = `Étape ${stepIndex + 1} · ${toolName(recipe.steps[stepIndex].toolId)} · ${option.label}`;
      byStep.set(stepIndex, [...(byStep.get(stepIndex) ?? []), { ...option, showIf: undefined, label }]);
    }
    return Array.from(byStep.entries());
  }, [fields, recipe]);

  const planState = { enabled, premium: premium || loading };
  // Offre gratuite : la zone annonce le plafond propre aux automatisations.
  const freeCap = isFreePlan(planState) ? AUTOMATION_LIMITS.free.maxFilesPerRun : undefined;
  const zoneConfig: ToolConfig = useMemo(
    () => ({
      accept: firstConfig?.accept ?? recipe.input,
      multiple: true,
      available: true,
      ...(freeCap !== undefined ? { maxFiles: freeCap } : {}),
    }),
    [firstConfig, recipe.input, freeCap],
  );

  const block = files.length > 0 ? recipeRunBlock(recipe, files, planState, new Set(locked ? [recipe.id] : [])) : null;
  // Une recette verrouillée est signalée même avant d'ajouter un fichier.
  const lockBlock = locked ? recipeRunBlock(recipe, [], planState, new Set([recipe.id])) : null;
  const shownBlock = block ?? lockBlock;

  const missingSecret = fields.some(({ stepIndex, option }) => {
    if (!option.required) return false;
    const value = secrets[stepIndex]?.[option.key];
    return value === undefined || String(value).trim() === "";
  });
  const canLaunch = files.length > 0 && !shownBlock && !missingSecret && !invalid && !loading && phase === "ready";
  const reason = invalid
    ? issues[0].message
    : shownBlock
      ? `${shownBlock.title}. ${shownBlock.message}`
      : files.length === 0
        ? "Ajoutez au moins un fichier."
        : missingSecret
          ? "Renseignez les informations demandées."
          : loading
            ? "Vérification de la licence en cours…"
            : null;

  const resetToReady = useCallback((keepFiles: boolean) => {
    setPhase("ready");
    setResult(null);
    setError(null);
    setProgress(null);
    setSecrets({});
    if (!keepFiles) setFiles([]);
  }, []);

  const launch = async () => {
    if (!canLaunch) return;
    // Quota KAYZEN Perso : en mode « séparément », chaque fichier compte (lot illimité avec l'offre).
    if (!(await essaiKayzenLot(`automatisation-${recipe.id}`, effectiveMode === "separate" ? files.length : 1))) return;
    const id = ++runId.current;
    const abort = new AbortController();
    controller.current = abort;
    const usedSecrets = secrets;
    const usedFiles = files;
    setInputFiles(usedFiles);
    setNotice(null);
    setError(null);
    setResult(null);
    setProgress(null);
    setPhase("running");
    let report;
    try {
      report = await run(recipe, usedFiles, effectiveMode, usedSecrets, {
        signal: abort.signal,
        onProgress: (p) => {
          if (runId.current === id) setProgress(p);
        },
      });
    } catch {
      if (runId.current !== id) return;
      setSecrets({});
      setError("Le traitement n'a pas pu aboutir. Vos fichiers n'ont pas quitté votre appareil.");
      setPhase("finished");
      return;
    }
    // Annulé, ou remplacé par une autre exécution : ce rapport est ignoré.
    if (runId.current !== id) return;
    setSecrets({});
    controller.current = null;
    if (report.cancelled) {
      setPhase("ready");
      setNotice("Traitement annulé.");
      return;
    }
    const produced: ProcessedFile[] = report.outcomes.flatMap((outcome) => ("files" in outcome ? outcome.files : []));
    const summary = failureSummary(report.outcomes, effectiveMode);
    if (produced.length === 0) {
      setError(summary ?? "Aucun fichier n'a été produit.");
    } else {
      const message = [...stepNotes(report.outcomes, effectiveMode), ...(summary ? [summary] : [])].join("\n");
      setResult({ files: produced, message: message || undefined });
      onDone(recipe.id);
    }
    setPhase("finished");
  };

  const cancel = () => {
    runId.current++;
    controller.current?.abort();
    controller.current = null;
    setSecrets({});
    setPhase("ready");
    setNotice("Traitement annulé.");
  };

  if (phase !== "ready") {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-8 pb-16 md:pt-10 md:pb-24">
        <h1 className="mb-6 !text-[length:clamp(1.5rem,1.2rem_+_1.4vw,2.25rem)]">{recipe.name}</h1>
        <ProcessingView
          progress={progress?.percent ?? 0}
          status={progress?.status ?? "Préparation…"}
          result={result}
          error={error}
          inputFiles={inputFiles}
          onReset={() => resetToReady(false)}
          onRetry={() => resetToReady(true)}
          onCancel={cancel}
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 pt-8 pb-16 md:pt-10 md:pb-24">
      <section aria-labelledby="automation-view-title">
        <h1 id="automation-view-title" className="mb-4 !text-[length:clamp(1.5rem,1.2rem_+_1.4vw,2.25rem)]">
          {recipe.name}
        </h1>
        <ol className="mb-6 flex flex-wrap gap-2 text-sm text-muted-foreground" aria-label="Étapes">
          {recipe.steps.map((step, index) => (
            <li key={index} className="rounded-full bg-secondary px-3 py-1">
              {index + 1}. {toolName(step.toolId)}
            </li>
          ))}
        </ol>

        {notice && (
          <p role="status" className="mb-6 rounded-2xl border border-border bg-secondary px-4 py-3 text-sm text-navy">
            {notice}
          </p>
        )}

        <FileUploadZone config={zoneConfig} files={files} onFilesChange={setFiles} />

        {canChooseMode && (
          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-semibold text-navy">Comment traiter les fichiers ?</legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              {(
                [
                  ["separate", "Chaque fichier séparément"],
                  ["together", "Tous les fichiers ensemble"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="run-mode"
                    value={value}
                    disabled={value === "separate" && separateImpossible}
                    checked={effectiveMode === value}
                    onChange={() => setMode(value)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {fields.length > 0 && (
          <fieldset className="mt-6 space-y-4 rounded-2xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold text-navy">Informations demandées au lancement</legend>
            {stepsWithFields.map(([stepIndex, options]) => (
              <ToolOptions
                key={stepIndex}
                options={options}
                values={secrets[stepIndex] ?? {}}
                onChange={(values) => setSecrets((current) => ({ ...current, [stepIndex]: values }))}
              />
            ))}
            <p className="text-xs text-muted-foreground">Ces informations ne sont ni enregistrées ni exportées.</p>
          </fieldset>
        )}

        {invalid && (
          <p role="alert" className="mt-6 rounded-2xl border border-bright-red/40 bg-bright-red/5 px-4 py-3 text-sm text-navy">
            Cette automatisation ne peut pas être lancée : {issues.map((issue) => issue.message).join(" ")}
          </p>
        )}

        {shownBlock && (
          <p role="alert" className="mt-6 rounded-2xl border border-bright-red/40 bg-bright-red/5 px-4 py-3 text-sm text-navy">
            <strong>{shownBlock.title}.</strong> {shownBlock.message}
          </p>
        )}

        {reason && !canLaunch && (
          <p id={reasonId} className="mt-4 text-sm text-muted-foreground">
            {reason}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-md btn-primary min-h-11"
            disabled={!canLaunch}
            aria-describedby={reason ? reasonId : undefined}
            onClick={() => void launch()}
          >
            Lancer
          </button>
          <button type="button" className="btn btn-md btn-outline" onClick={onBack}>
            Retour
          </button>
        </div>
      </section>
    </div>
  );
}
