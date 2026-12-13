import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ToolOptions } from "@/components/docusur/ToolOptions";
import { tools } from "@/constants/tools";
import { isSensitiveOption, startingExtensions } from "@/lib/automations/catalog";
import { stepCandidates, storableOptions, validateRecipe } from "@/lib/automations/recipe";
import type { Recipe, RecipeStep } from "@/lib/automations/types";
import { toolConfigs } from "@/lib/pdf/tool-config";
import { defaultOptionValues, isOptionVisible } from "@/lib/ux/option-persistence";

interface RecipeEditorProps {
  recipe: Recipe;
  /** Recette pas encore enregistrée : titre « Nouvelle automatisation ». */
  isNew?: boolean;
  onSave: (recipe: Recipe) => void;
  onCancel: () => void;
  /** Erreur d'enregistrement renvoyée par la page (stockage plein ou en lecture seule). */
  error?: string | null;
}

const FIELD =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";
const ICON_BUTTON =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3 font-display text-sm font-semibold text-navy transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-50";

/** Étape du brouillon avec un identifiant propre à l'éditeur (jamais enregistré). */
type EditorStep = RecipeStep & { id: string };

const toolName = (toolId: string) => tools.find((tool) => tool.id === toolId)?.name ?? toolId;

function extensionLabel(extension: string): string {
  return `${extension.slice(1).toUpperCase()} (${extension})`;
}

export function RecipeEditor({ recipe, isNew = false, onSave, onCancel, error }: RecipeEditorProps) {
  const [meta, setMeta] = useState<Omit<Recipe, "steps">>(() => {
    const { steps: _steps, ...rest } = recipe;
    return rest;
  });
  const [items, setItems] = useState<EditorStep[]>(() => recipe.steps.map((step) => ({ ...step, id: crypto.randomUUID() })));
  const [picking, setPicking] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const draft: Recipe = useMemo(
    () => ({ ...meta, steps: items.map(({ id: _id, ...step }) => step) }),
    [meta, items],
  );
  const setDraft = (next: Recipe) => {
    const { steps: _steps, ...rest } = next;
    setMeta(rest);
  };

  // Après chaque rendu, place le focus là où l'action vient de le demander.
  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = root.current?.querySelector<HTMLElement>(pendingFocus.current);
    pendingFocus.current = null;
    target?.focus();
  });

  const issues = useMemo(() => validateRecipe(draft), [draft]);
  const recipeIssues = issues.filter((issue) => issue.stepIndex === -1);
  const canSave = draft.name.trim() !== "" && issues.length === 0;
  const candidates = stepCandidates(draft, draft.steps.length);

  const stepSelector = (id: string, part: string) => `[data-step-id="${id}"] [data-part="${part}"]`;

  const addStep = (toolId: string) => {
    const options = storableOptions(toolId, defaultOptionValues(toolConfigs[toolId]?.options));
    const id = crypto.randomUUID();
    setItems([...items, { id, toolId, options }]);
    setPicking(false);
    pendingFocus.current = stepSelector(id, "heading");
    setAnnouncement(`Étape ajoutée en position ${items.length + 1}.`);
  };

  const closePicker = () => {
    setPicking(false);
    pendingFocus.current = "[data-add-step]";
  };

  const move = (index: number, delta: number) => {
    const next = [...items];
    const target = index + delta;
    [next[index], next[target]] = [next[target], next[index]];
    const id = next[target].id;
    const stillCanMove = delta < 0 ? target > 0 : target < next.length - 1;
    setItems(next);
    pendingFocus.current = stepSelector(id, stillCanMove ? (delta < 0 ? "up" : "down") : "heading");
    setAnnouncement(`Étape déplacée en position ${target + 1}.`);
  };

  const removeStep = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    const neighbour = next[index] ?? next[index - 1];
    setItems(next);
    pendingFocus.current = neighbour ? stepSelector(neighbour.id, "heading") : "[data-add-step]";
    setAnnouncement("Étape retirée.");
  };

  const submit = () => {
    onSave({
      ...draft,
      name: draft.name.trim(),
      steps: draft.steps.map((step) => ({ ...step, options: storableOptions(step.toolId, step.options) })),
    });
  };

  return (
    <div ref={root} className="max-w-4xl mx-auto px-4 md:px-6 pt-8 pb-16 md:pt-10 md:pb-24">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <section aria-labelledby="editor-title" className="space-y-6">
        <h1 id="editor-title" className="!text-[length:clamp(1.5rem,1.2rem_+_1.4vw,2.25rem)]">
          {isNew ? "Nouvelle automatisation" : "Modifier l'automatisation"}
        </h1>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="recipe-name" className="text-sm font-semibold text-navy">
              Nom de l'automatisation
            </label>
            <input
              id="recipe-name"
              type="text"
              className={FIELD}
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="recipe-input" className="text-sm font-semibold text-navy">
              Type de fichier de départ
            </label>
            <select
              id="recipe-input"
              className={FIELD}
              value={draft.input}
              disabled={draft.steps.length > 0}
              onChange={(event) => setDraft({ ...draft, input: event.target.value })}
            >
              {startingExtensions().map((extension) => (
                <option key={extension} value={extension}>
                  {extensionLabel(extension)}
                </option>
              ))}
            </select>
            {draft.steps.length > 0 && (
              <p className="text-xs text-muted-foreground">Retirez toutes les étapes pour changer le type de départ.</p>
            )}
          </div>
        </div>

        {recipeIssues.map((issue) => (
          <p key={issue.message} className="rounded-2xl border border-border bg-secondary px-4 py-3 text-sm text-navy">
            {issue.message}
          </p>
        ))}

        <ol className="space-y-4" aria-label="Étapes de l'automatisation">
          {items.map((step, index) => {
            const number = index + 1;
            const definitions = toolConfigs[step.toolId]?.options ?? [];
            const sensitive = definitions.filter((option) => isSensitiveOption(option) && isOptionVisible(option, definitions, step.options));
            const visibleDefinitions = definitions.filter((option) => !isSensitiveOption(option));
            const stepIssues = issues.filter((issue) => issue.stepIndex === index);
            return (
              <li key={step.id} data-step-id={step.id} className="rounded-2xl border border-border bg-card p-5 shadow-e1">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 data-part="heading" tabIndex={-1} className="font-display text-lg font-bold text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    Étape {number} · {toolName(step.toolId)}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" data-part="up" className={ICON_BUTTON} disabled={index === 0} aria-label={`Monter l'étape ${number}`} onClick={() => move(index, -1)}>
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      Monter
                    </button>
                    <button
                      type="button"
                      data-part="down"
                      className={ICON_BUTTON}
                      disabled={index === items.length - 1}
                      aria-label={`Descendre l'étape ${number}`}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      Descendre
                    </button>
                    <button
                      type="button"
                      className={ICON_BUTTON}
                      aria-label={`Retirer l'étape ${number}`}
                      onClick={() => removeStep(index)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Retirer
                    </button>
                  </div>
                </div>

                {stepIssues.map((issue) => (
                  <p key={issue.message} role="alert" className="mb-3 rounded-xl border border-bright-red/40 bg-bright-red/5 px-3 py-2 text-sm text-navy">
                    {issue.message}
                  </p>
                ))}

                {visibleDefinitions.length > 0 && (
                  <ToolOptions
                    options={visibleDefinitions}
                    values={step.options}
                    onChange={(values) => setItems(items.map((s, i) => (i === index ? { ...s, options: values } : s)))}
                  />
                )}
                {sensitive.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                    {sensitive.map((option) => (
                      <li key={option.key}>{option.label} : demandé au lancement</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>

        <div>
          {picking ? (
            <div
              className="rounded-2xl border border-border bg-card p-2 shadow-e1"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closePicker();
                }
              }}
            >
              <Command>
                <CommandInput autoFocus placeholder="Rechercher un outil…" aria-label="Rechercher un outil" />
                <CommandList>
                  <CommandEmpty>Aucun outil ne correspond.</CommandEmpty>
                  <CommandGroup heading="Outils disponibles pour cette étape">
                    {candidates.map((tool) => (
                      <CommandItem key={tool.id} value={tool.name} keywords={[tool.description]} onSelect={() => addStep(tool.id)} className="min-h-11 rounded-lg">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{tool.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{tool.description}</span>
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
              <button type="button" className="btn btn-sm btn-outline m-2" onClick={closePicker}>
                Annuler
              </button>
            </div>
          ) : (
            <button type="button" data-add-step className="btn btn-md btn-outline" onClick={() => setPicking(true)}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Ajouter une étape
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-2xl border border-bright-red/40 bg-bright-red/5 px-4 py-3 text-sm text-navy">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-md btn-primary" disabled={!canSave} onClick={submit}>
            Enregistrer
          </button>
          <button type="button" className="btn btn-md btn-outline" onClick={onCancel}>
            Annuler
          </button>
        </div>
      </section>
    </div>
  );
}
