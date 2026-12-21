import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Hourglass, RotateCcw, ShieldCheck } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { tools } from '@/constants/tools';
import { toolConfigs } from '@/lib/pdf/tool-config';
import { processors } from '@/lib/pdf/processors';
import { essaiKayzen } from '@/lib/kayzen-perso';
import type { ProcessedResult } from '@/lib/pdf/types';
import { addHistoryEntry } from '@/lib/session-history';
import { useNewerVersionCheck } from '@/hooks/use-newer-version-check';
import { categoryStyle } from '@/lib/ux/category-style';
import { intakeFiles } from '@/lib/ux/file-intake';
import { clearHandoff, peekHandoff } from '@/lib/ux/handoff';
import {
  clearSavedOptions, defaultOptionValues, initialOptionValues, isPersistableOption, saveOptions,
  type OptionValues,
} from '@/lib/ux/option-persistence';
import { getDisabledReason } from '@/lib/ux/tool-help';
import { recordToolUse } from '@/lib/ux/tool-prefs';
import { FileUploadZone } from '@/components/docusur/FileUploadZone';
import { ToolOptions } from '@/components/docusur/ToolOptions';
import { ProcessingView } from '@/components/docusur/ProcessingView';
import { AnalysisResultView } from '@/components/docusur/AnalysisResultView';
import { CameraScanner } from '@/components/docusur/CameraScanner';
import { PdfEditor } from '@/components/docusur/PdfEditor';
import { FormFiller } from '@/components/docusur/FormFiller';
import { BookmarkEditor } from '@/components/docusur/BookmarkEditor';
import { AreaRedactor } from '@/components/docusur/AreaRedactor';
import { Breadcrumb } from '@/components/docusur/tool/Breadcrumb';
import { FavoriteButton } from '@/components/docusur/tool/FavoriteButton';
import { ToolHelp } from '@/components/docusur/tool/ToolHelp';
import { PremiumBadge } from '@/components/docusur/premium/PremiumBadge';
import { UpgradeNotice } from '@/components/docusur/premium/UpgradeNotice';
import { usePremium } from '@/hooks/use-premium';
import { planBlockFor } from '@/lib/premium/limits';
import { isPremiumOnlyTool } from '@/lib/premium/plans';
import { toolMeta } from '@/lib/seo/routes';
import { toolOfferPrice } from '@/lib/seo/jsonld';

type Stage = 'upload' | 'processing' | 'done' | 'error';

const CUSTOM_TOOLS = new Set(['scanner-camera', 'editeur-pdf', 'remplir-formulaire', 'signets', 'censurer-zones']);

const isApple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');

const ToolNotFound = () => {
  // Le serveur répond 200 à toute adresse : cette balise évite l'indexation
  // d'une page d'outil qui n'existe pas.
  useEffect(() => {
    const robots = document.head.querySelector('meta[name="robots"]');
    const previous = robots?.getAttribute('content') ?? null;
    robots?.setAttribute('content', 'noindex, follow');
    const previousTitle = document.title;
    document.title = 'Outil introuvable | DocuSûr';
    return () => {
      if (previous !== null) robots?.setAttribute('content', previous);
      document.title = previousTitle;
    };
  }, []);

  // Un outil ajouté depuis la version en cache : on passe à la version récente.
  const checking = useNewerVersionCheck();

  if (checking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center" role="status">
        <p className="text-muted-foreground">Recherche de la dernière version du site…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="eyebrow mb-3">Outil introuvable</p>
      <h1 className="mb-4 text-3xl">Cet outil n'existe pas ou a changé d'adresse</h1>
      <p className="mb-8 text-muted-foreground">Retrouvez tous les outils disponibles dans la liste complète.</p>
      <Link to="/outils" className="btn btn-md btn-primary">Voir tous les outils</Link>
    </div>
  );
};

const ToolPageInner = () => {
  const { id } = useParams<{ id: string }>();
  const tool = tools.find((t) => t.id === id);
  const config = id ? toolConfigs[id] : undefined;

  // Fichiers transmis par « Continuer avec un autre outil » (mémoire de l'onglet).
  const [files, setFiles] = useState<File[]>(() =>
    config && id && !config.noInput ? intakeFiles(config, [], peekHandoff(id)).files : [],
  );
  const [handedOff, setHandedOff] = useState(() => files.length);
  // key={id} remonte le composant à chaque outil : l'état initial suffit.
  const [options, setOptions] = useState<OptionValues>(() => (id ? initialOptionValues(id, config?.options) : {}));
  const [stage, setStage] = useState<Stage>('upload');
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<ProcessedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [nudge, setNudge] = useState(false);

  // Numéro du traitement en cours. Il change à l'abandon et au démontage :
  // un résultat qui arrive avec un ancien numéro est ignoré (ni affichage,
  // ni écriture dans l'historique).
  const runId = useRef(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const returnedToForm = useRef(false);
  const reasonId = useId();
  const planBlockId = useId();

  useEffect(() => {
    clearHandoff();
    return () => { runId.current += 1; };
  }, []);

  // Titre, description et données structurées par outil.
  useEffect(() => {
    if (!tool) return;
    const prevTitle = document.title;
    // Même source que le prérendu (lib/seo/routes.ts) : le texte dépend de l'offre.
    const { title, description } = toolMeta(tool);
    document.title = title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute('content') || '';
    meta?.setAttribute('content', description);

    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify([
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: `${tool.name} — DocuSûr`,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description,
        offers: { '@type': 'Offer', price: toolOfferPrice(tool), priceCurrency: 'EUR' },
        url: absoluteUrl(`/outils/${tool.id}`),
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Accueil', item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Outils', item: absoluteUrl('/outils') },
          { '@type': 'ListItem', position: 3, name: tool.name, item: absoluteUrl(`/outils/${tool.id}`) },
        ],
      },
    ]);
    document.head.appendChild(ld);

    return () => {
      document.title = prevTitle;
      meta?.setAttribute('content', prevDesc);
      ld.remove();
    };
  }, [tool]);

  const disabledReason = useMemo(
    () => (config ? getDisabledReason(config, files, options) : 'Outil indisponible.'),
    [config, files, options],
  );

  // Plafond de l'offre gratuite qui empêche le lancement. Toujours `null`
  // quand l'offre Premium est désactivée ou la licence active.
  const premium = usePremium();
  const planBlock = useMemo(
    () => (premium.loading || !id ? null : planBlockFor(id, files, premium, tool?.name)),
    [premium, id, files, tool],
  );

  const handleProcess = useCallback(async () => {
    if (!id || !tool || !config || !processors[id]) return;
    // Licence en cours de vérification : on ne lance ni ne bloque à l'aveugle.
    if (premium.loading) return;
    // Fichier manquant, limite technique, champ obligatoire, ou plafond de l'offre gratuite.
    if (getDisabledReason(config, files, options) || planBlock) {
      setNudge(true);
      return;
    }
    // Quota KAYZEN Perso (5/jour sans compte, 20 avec compte) : refusé, la fenêtre d'offre s'affiche.
    if (!(await essaiKayzen(id))) return;
    const run = ++runId.current;
    const stale = () => runId.current !== run;
    // Seuls les listes de choix et les nombres sont retenus (voir option-persistence).
    saveOptions(id, config.options, options);
    setNudge(false);
    setNotice('');
    setHandedOff(0);
    setResult(null);
    setError(null);
    setProgress(0);
    setStatus('Initialisation…');
    setStage('processing');

    try {
      const res = await processors[id](files, (p, s) => {
        if (stale()) return;
        setProgress(p);
        if (s) setStatus(s);
      }, options);
      if (stale()) return;
      setResult(res);
      setStage('done');
      recordToolUse(id);
      // Historique local : nom et taille uniquement, effacés au bout d'une heure.
      for (const f of files) {
        addHistoryEntry({ fileName: f.name, toolId: id, toolName: tool.name, fileSize: f.size }).catch(() => undefined);
      }
    } catch (err: unknown) {
      if (stale()) return;
      setError(err instanceof Error && err.message ? err.message : 'Une erreur est survenue pendant le traitement.');
      setStage('error');
    }
  }, [id, tool, config, files, options, premium.loading, planBlock]);

  const backToForm = (message: string, keepFiles: boolean) => {
    runId.current += 1;
    returnedToForm.current = true;
    if (!keepFiles) setFiles([]);
    setStage('upload');
    setProgress(0);
    setStatus('');
    setResult(null);
    setError(null);
    setNotice(message);
  };
  const handleReset = () => backToForm('', false);
  const handleRetry = () => backToForm('', true);
  const handleCancel = () => backToForm('Traitement abandonné : son résultat sera ignoré. Vos fichiers et réglages sont conservés.', true);

  // Au retour sur le formulaire, le focus revient au titre de l'outil.
  useEffect(() => {
    if (stage === 'upload' && returnedToForm.current) {
      returnedToForm.current = false;
      titleRef.current?.focus();
    }
  }, [stage]);

  // Ctrl/Cmd + Entrée lance le traitement depuis n'importe quel champ.
  const launch = useRef(handleProcess);
  launch.current = handleProcess;
  const isStandardForm = !!config?.available && !!id && !CUSTOM_TOOLS.has(id);
  useEffect(() => {
    if (!isStandardForm || stage !== 'upload') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.repeat) {
        event.preventDefault();
        void launch.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isStandardForm, stage]);

  // Fermer l'onglet pendant un traitement ferait perdre le travail en cours.
  useEffect(() => {
    if (stage !== 'processing') return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [stage]);

  if (!tool || !config || !id) return <ToolNotFound />;

  const style = categoryStyle(tool.category);
  const relatedTools = tools.filter((t) => t.category === tool.category && t.id !== tool.id).slice(0, 6);
  const defaults = defaultOptionValues(config.options);
  const persistable = (config.options ?? []).filter(isPersistableOption);
  const differsFromDefaults = persistable.some((option) => options[option.key] !== defaults[option.key]);
  const showOptions = !!config.options && (config.noInput || files.length > 0);
  // Un outil réservé affiche l'encart d'emblée ; un plafond de taille ou de
  // nombre ne s'affiche que si rien d'autre (limite technique, champ manquant)
  // n'empêche déjà le lancement.
  const showPlanBlock = !!planBlock && (planBlock.kind === 'premium-tool' || !disabledReason);
  const blocked = !!disabledReason || !!planBlock;

  const resetOptions = () => {
    clearSavedOptions(id);
    setOptions((current) => {
      const next = { ...current };
      for (const option of persistable) {
        if (defaults[option.key] === undefined) delete next[option.key];
        else next[option.key] = defaults[option.key];
      }
      return next;
    });
    setNotice('Réglages par défaut rétablis.');
  };

  return (
    <div className="min-h-screen bg-background py-6 sm:py-10">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Breadcrumb
          items={[
            { label: 'Accueil', to: '/' },
            { label: 'Outils', to: '/outils' },
            { label: tool.category, to: `/outils?categorie=${encodeURIComponent(tool.category)}` },
            { label: tool.name },
          ]}
        />

        <header className="fade-up mb-8 flex flex-wrap items-start gap-4 sm:mb-10 sm:gap-5">
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:h-16 sm:w-16 ${style.tint} ${style.text}`}>
            <tool.icon className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 basis-56">
            <p className={`mb-1 font-display text-xs font-bold uppercase tracking-[0.1em] ${style.text}`}>
              {tool.category}
              {premium.enabled && isPremiumOnlyTool(tool.id) && (
                <PremiumBadge className="ml-2 align-middle" srLabel="Outil réservé à l'offre Premium" />
              )}
            </p>
            <h1 ref={titleRef} tabIndex={-1} className="text-3xl outline-none sm:text-4xl">{tool.name}</h1>
            <p className="mt-2 text-muted-foreground">{tool.description}</p>
          </div>
          <FavoriteButton toolId={tool.id} toolName={tool.name} withLabel />
        </header>

        {!config.available ? (
          <div className="card-surface space-y-3 p-8 text-center">
            <Hourglass className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="text-xl">Cet outil n'est pas encore disponible</h2>
            {config.comingSoonMessage && <p className="mx-auto max-w-lg text-sm text-muted-foreground">{config.comingSoonMessage}</p>}
            <Link to="/outils" className="btn btn-md btn-primary">Voir les outils disponibles</Link>
          </div>
        ) : id === 'scanner-camera' ? (
          <CameraScanner onUsed={() => recordToolUse(id)} />
        ) : id === 'editeur-pdf' ? (
          <PdfEditor onUsed={() => recordToolUse(id)} />
        ) : id === 'remplir-formulaire' ? (
          <FormFiller onUsed={() => recordToolUse(id)} />
        ) : id === 'signets' ? (
          <BookmarkEditor onUsed={() => recordToolUse(id)} />
        ) : id === 'censurer-zones' ? (
          <AreaRedactor onUsed={() => recordToolUse(id)} />
        ) : (
          <>
            {stage === 'upload' && (
              <div className="space-y-6">
                {handedOff > 0 && files.length > 0 && (
                  <p className="rounded-xl bg-secondary px-4 py-3 text-sm text-foreground">
                    {handedOff > 1 ? `${handedOff} fichiers repris` : `« ${files[0].name} » repris`} de l'outil précédent, sans quitter l'onglet.
                  </p>
                )}

                {!config.noInput && (
                  <section aria-label="Fichiers à traiter">
                    <FileUploadZone config={config} files={files} onFilesChange={setFiles} />
                  </section>
                )}

                {showOptions && config.options && (
                  <section aria-label="Options de l'outil" className="fade-up space-y-2">
                    <ToolOptions options={config.options} values={options} onChange={setOptions} />
                    {differsFromDefaults && (
                      <button
                        type="button"
                        onClick={resetOptions}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" /> Rétablir les réglages par défaut
                      </button>
                    )}
                  </section>
                )}

                <section aria-label="Lancement" className="space-y-3">
                  {showPlanBlock && planBlock && <UpgradeNotice block={planBlock} id={planBlockId} emphasized={nudge} />}
                  {/* aria-disabled plutôt que disabled : le bouton reste atteignable au
                      clavier et sa raison d'indisponibilité est lue avec lui. */}
                  <button
                    type="button"
                    onClick={handleProcess}
                    aria-disabled={blocked ? true : undefined}
                    aria-describedby={showPlanBlock ? planBlockId : disabledReason ? reasonId : undefined}
                    aria-keyshortcuts="Control+Enter Meta+Enter"
                    className={`btn btn-lg btn-primary w-full text-lg ${blocked ? 'cursor-not-allowed opacity-50 shadow-none' : ''}`}
                  >
                    Lancer le traitement
                  </button>
                  {showPlanBlock ? null : disabledReason ? (
                    <p
                      id={reasonId}
                      role="status"
                      className={`text-center text-sm ${nudge ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}
                    >
                      {disabledReason}
                    </p>
                  ) : (
                    <p className="hidden text-center text-xs text-muted-foreground sm:block">
                      Raccourci : <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-sans font-semibold">{isApple ? '⌘' : 'Ctrl'}</kbd>
                      {' + '}
                      <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-sans font-semibold">Entrée</kbd>
                    </p>
                  )}
                  <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Traitement dans votre navigateur : vos fichiers ne sont pas téléversés.{' '}
                      <Link to="/securite" className="font-semibold text-primary underline-offset-4 hover:underline">
                        Comment ça marche
                      </Link>
                    </span>
                  </p>
                </section>
              </div>
            )}

            {stage !== 'upload' && (
              id === 'analyse-structure' && stage === 'done' && result ? (
                <AnalysisResultView result={result} onReset={handleReset} />
              ) : (
                <ProcessingView
                  progress={progress}
                  status={status}
                  result={result}
                  error={error}
                  onReset={handleReset}
                  onRetry={handleRetry}
                  onCancel={handleCancel}
                  inputFiles={files}
                  toolId={id}
                />
              )
            )}

            <p className="sr-only" role="status" aria-live="polite">{notice}</p>
            {notice && stage === 'upload' && (
              <p aria-hidden="true" className="mt-4 text-center text-sm text-muted-foreground">{notice}</p>
            )}

            <ToolHelp config={config} toolId={id} />
          </>
        )}

        {relatedTools.length > 0 && (
          <section aria-labelledby="outils-proches" className="mt-14 border-t border-border pt-10">
            <h2 id="outils-proches" className="mb-5 text-2xl">Outils de la même famille</h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {relatedTools.map((t) => (
                <li key={t.id}>
                  <Link
                    to={`/outils/${t.id}`}
                    className="flex h-full min-h-14 items-center gap-3 rounded-xl border border-border bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-e2"
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.tint} ${style.text}`}>
                      <t.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-sm font-bold text-navy">{t.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to={`/outils?categorie=${encodeURIComponent(tool.category)}`}
              className="mt-4 inline-flex min-h-11 items-center font-display text-sm font-bold text-primary underline-offset-4 hover:underline"
            >
              Tous les outils « {tool.category} »
            </Link>
          </section>
        )}
      </div>
    </div>
  );
};

// key={id} force un remontage complet (état remis à zéro de façon synchrone)
// quand on navigue d'un outil à un autre sur la même route /outils/:id.
const ToolPage = () => {
  const { id } = useParams<{ id: string }>();
  return <ToolPageInner key={id} />;
};

export default ToolPage;
