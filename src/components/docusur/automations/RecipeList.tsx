import { useId, useState } from "react";
import { ChevronRight, Copy, Download, Lock, Pencil, Play, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { tools } from "@/constants/tools";
import { validateRecipe } from "@/lib/automations/recipe";
import type { Recipe } from "@/lib/automations/types";

const ACTION =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 font-display text-sm font-semibold text-navy transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-50";

export function StepPills({ recipe }: { recipe: Pick<Recipe, "steps"> }) {
  if (recipe.steps.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune étape pour l'instant.</p>;
  }
  return (
    <ol className="flex flex-wrap items-center gap-1.5" aria-label="Étapes">
      {recipe.steps.map((step, index) => (
        <li key={index} className="flex items-center gap-1.5">
          {index > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-navy">
            {tools.find((tool) => tool.id === step.toolId)?.name ?? step.toolId}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface RecipeListProps {
  recipes: Recipe[];
  /** Recettes réservées à Premium : ni lancement ni modification. */
  locked: Set<string>;
  onRun(recipe: Recipe): void;
  onEdit(recipe: Recipe): void;
  onDuplicate(recipe: Recipe): void;
  onExport(recipe: Recipe): void;
  onDelete(recipe: Recipe): void;
}

export function RecipeList({ recipes, locked, onRun, onEdit, onDuplicate, onExport, onDelete }: RecipeListProps) {
  const [pending, setPending] = useState<Recipe | null>(null);
  const reasonPrefix = useId();

  return (
    <>
      <ul className="space-y-3">
        {recipes.map((recipe) => {
          const isLocked = locked.has(recipe.id);
          const issues = validateRecipe(recipe);
          const reasonId = `${reasonPrefix}-${recipe.id}`;
          return (
            <li key={recipe.id} aria-label={recipe.name} className="rounded-2xl border border-border bg-card p-5 shadow-e1">
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-display text-lg font-bold text-navy">{recipe.name}</h3>
                {isLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Réservé à Premium
                  </span>
                )}
              </div>
              <StepPills recipe={recipe} />
              {issues.length > 0 && (
                <p id={reasonId} className="mt-3 text-sm text-bright-red">
                  Cette automatisation ne peut pas être lancée : {issues.map((issue) => issue.message).join(" ")}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-primary min-h-11"
                  disabled={isLocked || issues.length > 0}
                  aria-describedby={issues.length > 0 ? reasonId : undefined}
                  onClick={() => onRun(recipe)}>
                  <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Lancer
                  <span className="sr-only"> {recipe.name}</span>
                </button>
                <button type="button" className={ACTION} disabled={isLocked} onClick={() => onEdit(recipe)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Modifier<span className="sr-only"> {recipe.name}</span>
                </button>
                <button type="button" className={ACTION} onClick={() => onDuplicate(recipe)}>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Dupliquer<span className="sr-only"> {recipe.name}</span>
                </button>
                <button type="button" className={ACTION} onClick={() => onExport(recipe)}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Exporter<span className="sr-only"> {recipe.name}</span>
                </button>
                <button type="button" className={ACTION} onClick={() => setPending(recipe)}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Supprimer<span className="sr-only"> {recipe.name}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer cette automatisation ?</DialogTitle>
            <DialogDescription>
              « {pending?.name} » sera supprimée de cet appareil. Exportez-la d'abord si vous voulez la conserver.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setPending(null)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (pending) onDelete(pending);
                setPending(null);
              }}
            >
              Supprimer définitivement
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
