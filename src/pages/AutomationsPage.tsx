import { useRef, useState } from "react";
import { Upload, Download, Plus, Copy, Play } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Breadcrumb } from "@/components/docusur/ui/Breadcrumb";
import { RecipeEditor } from "@/components/docusur/automations/RecipeEditor";
import { RecipeRunner } from "@/components/docusur/automations/RecipeRunner";
import { RecipeList, StepPills } from "@/components/docusur/automations/RecipeList";
import { READ_ONLY_MESSAGE, useRecipes } from "@/hooks/use-recipes";
import { createRecipe } from "@/lib/automations/recipe";
import { exportAllRecipes, exportRecipe } from "@/lib/automations/storage";
import { TEMPLATES, type RecipeTemplate } from "@/lib/automations/templates";
import type { Recipe } from "@/lib/automations/types";
import { downloadBlob } from "@/lib/pdf/download";

type View = { kind: "list" } | { kind: "edit"; recipe: Recipe } | { kind: "run"; recipe: Recipe };
type Notice = { tone: "error" | "info"; text: string };

function fromTemplate(template: RecipeTemplate): Recipe {
  const now = Date.now();
  return { ...template.recipe, id: crypto.randomUUID(), createdAt: now, lastUsedAt: now };
}

export default function AutomationsPage() {
  const { recipes, warning, readOnly, save, remove, markUsed, importText, reset } = useRecipes();
  const [resetOpen, setResetOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "list" });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const create = () => {
    if (readOnly) return setNotice({ tone: "error", text: READ_ONLY_MESSAGE });
    openEditor(createRecipe("Nouvelle automatisation", ".pdf"));
  };

  const openEditor = (recipe: Recipe) => {
    setNotice(null);
    setEditError(null);
    setView({ kind: "edit", recipe });
  };

  const saveEdited = (recipe: Recipe) => {
    const error = save(recipe);
    if (error) return setEditError(error);
    setNotice({ tone: "info", text: `« ${recipe.name} » a été enregistrée.` });
    setView({ kind: "list" });
  };

  const duplicate = (recipe: Recipe) => {
    const now = Date.now();
    const error = save({ ...recipe, id: crypto.randomUUID(), name: `${recipe.name} (copie)`, createdAt: now, lastUsedAt: now });
    setNotice(error ? { tone: "error", text: error } : { tone: "info", text: `« ${recipe.name} » a été dupliquée.` });
  };

  const copyTemplate = (template: RecipeTemplate) => {
    const error = save(fromTemplate(template));
    setNotice(error ? { tone: "error", text: error } : { tone: "info", text: `« ${template.name} » a été ajoutée à vos automatisations.` });
  };

  const exportOne = (recipe: Recipe) => {
    const { blob, filename } = exportRecipe(recipe);
    downloadBlob(blob, filename);
  };

  const exportAll = () => {
    const { blob, filename } = exportAllRecipes(recipes);
    downloadBlob(blob, filename);
    setNotice({
      tone: "info",
      text: `${recipes.length === 1 ? "1 automatisation sauvegardée" : `${recipes.length} automatisations sauvegardées`} dans « ${filename} ». Importez ce fichier sur un autre appareil pour les y retrouver.`,
    });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    let content: string | null;
    try {
      content = await file.text();
    } catch {
      content = null;
    }
    const result = content === null ? { error: "Ce fichier n'a pas pu être lu." } : importText(content);
    setNotice("error" in result ? { tone: "error", text: result.error } : { tone: "info", text: result.message });
    if (fileInput.current) fileInput.current.value = "";
  };

  if (view.kind === "edit") {
    return (
      <RecipeEditor
        key={view.recipe.id}
        recipe={view.recipe}
        isNew={!recipes.some((r) => r.id === view.recipe.id)}
        error={editError}
        onSave={saveEdited}
        onCancel={() => setView({ kind: "list" })}
      />
    );
  }

  if (view.kind === "run") {
    const running = view.recipe;
    return (
      <RecipeRunner
        key={running.id}
        recipe={running}
        // Un modèle lancé via « Utiliser » n'est pas enregistré : rien à marquer.
        onDone={(id) => recipes.some((r) => r.id === id) && markUsed(id)}
        onBack={() => setView({ kind: "list" })}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 pt-8 pb-16 md:pt-10 md:pb-24">
      <Breadcrumb current="Automatisations" className="mb-6" />

      <header className="fade-up mb-8">
        <p className="eyebrow mb-3">Enchaînez vos outils</p>
        <h1 className="mb-4 !text-[length:clamp(2rem,1.4rem_+_2.4vw,3.25rem)]">Automatisations</h1>
        <p className="measure text-muted-foreground leading-relaxed">
          Enregistrez un enchaînement d'outils, par exemple compresser puis protéger, et rejouez-le en un clic sur de
          nouveaux fichiers. Tout se passe dans votre navigateur : vos fichiers ne quittent pas votre appareil, et les
          mots de passe ne sont jamais enregistrés.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-md btn-primary" onClick={create}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Nouvelle automatisation
          </button>
          <button type="button" className="btn btn-md btn-outline" onClick={() => fileInput.current?.click()}>
            <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
            Importer
          </button>
          <button type="button" className="btn btn-md btn-outline" onClick={exportAll} disabled={recipes.length === 0}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            Tout exporter
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Importer des automatisations (fichier .json)"
            onChange={(event) => void importFile(event.target.files?.[0])}
          />
        </div>
        <p className="measure mt-4 text-sm text-muted-foreground">
          Vos automatisations sont enregistrées dans ce navigateur seulement. Pour les retrouver sur un autre appareil,
          « Tout exporter » crée un fichier avec toutes vos automatisations et leur historique d'utilisation ; importez-le
          sur l'autre appareil. Aucun serveur n'intervient. Une automatisation déjà présente n'est pas dupliquée, et rien
          n'est écrasé.
        </p>
      </header>

      {warning && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-bright-red/40 bg-bright-red/5 px-4 py-3 text-sm text-navy">
          <p className="flex-1">{warning}</p>
          {readOnly && (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setResetOpen(true)}>
              Repartir de zéro
            </button>
          )}
        </div>
      )}

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${
            notice.tone === "error" ? "border-bright-red/40 bg-bright-red/5 text-navy" : "border-border bg-secondary text-navy"
          }`}
        >
          {notice.text}
        </p>
      )}

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Repartir de zéro ?</DialogTitle>
            <DialogDescription>
              Les données illisibles seront effacées de cet appareil, sans retour possible. Vous pourrez ensuite enregistrer de nouvelles automatisations.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setResetOpen(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                reset();
                setNotice(null);
                setResetOpen(false);
              }}
            >
              Effacer et repartir de zéro
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section aria-labelledby="mes-automatisations" className="mb-12">
        <h2 id="mes-automatisations" className="mb-4 text-xl">
          Mes automatisations
        </h2>
        {recipes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Rien d'enregistré pour l'instant. Créez une automatisation, importez-en une, ou partez d'un modèle ci-dessous.
          </p>
        ) : (
          <RecipeList
            recipes={recipes}
            onRun={(recipe) => setView({ kind: "run", recipe })}
            onEdit={openEditor}
            onDuplicate={duplicate}
            onExport={exportOne}
            onDelete={(recipe) => {
              const error = remove(recipe.id);
              setNotice(error ? { tone: "error", text: error } : null);
            }}
          />
        )}
      </section>

      <section aria-labelledby="modeles">
        <h2 id="modeles" className="mb-4 text-xl">
          Modèles
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {TEMPLATES.map((template) => (
            <li key={template.id} className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-e1">
              <h3 className="mb-1 font-display text-base font-bold text-navy">{template.name}</h3>
              <p className="mb-3 text-sm text-muted-foreground">{template.description}</p>
              <StepPills recipe={template.recipe} />
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <button
                  type="button"
                  className="btn btn-sm btn-primary min-h-11"
                  onClick={() => setView({ kind: "run", recipe: fromTemplate(template) })}
                >
                  <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Utiliser<span className="sr-only"> {template.name}</span>
                </button>
                <button type="button" className="btn btn-sm btn-outline min-h-11" onClick={() => copyTemplate(template)}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Copier dans mes automatisations<span className="sr-only"> : {template.name}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
