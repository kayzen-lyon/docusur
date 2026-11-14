import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, User, Calendar, Hash, Layers, Type, Download,
  ChevronRight, Code, ShieldAlert, ShieldCheck, AlertTriangle,
  Fingerprint, Eye, FileWarning, Gauge, Check, Copy,
} from 'lucide-react';
import { downloadBlob } from '@/lib/pdf/download';
import type { ProcessedResult } from '@/lib/pdf/types';

interface AnalysisData {
  metadata: Record<string, string>;
  sections: { title: string; page: number; level: number; wordCount: number }[];
  summary: { pages: number; words: number; characters: number; sectionsCount: number };
}

interface Props {
  result: ProcessedResult;
  onReset: () => void;
}

const metaIcons: Record<string, typeof FileText> = {
  'Titre': FileText, 'Auteur': User, 'Date de création': Calendar,
  'Dernière modification': Calendar, 'Nombre de pages': Hash,
  'Nombre de mots': Type, 'Sections détectées': Layers,
};

interface ComplianceCheck {
  label: string;
  status: 'ok' | 'warning' | 'danger';
  message: string;
  icon: typeof ShieldCheck;
  action?: { label: string; route: string };
}

// Six contrôles simples sur les métadonnées et la structure. L'indice qui en
// découle est indicatif : ce n'est pas un audit de sécurité, et l'interface le dit.
function computeCompliance(data: AnalysisData): { score: number; checks: ComplianceCheck[] } {
  const checks: ComplianceCheck[] = [];
  let score = 100;

  const author = data.metadata['Auteur'];
  if (author && author.trim()) {
    checks.push({
      label: 'Auteur visible',
      status: 'danger',
      message: `Le champ auteur contient « ${author} » : toute personne qui reçoit le fichier peut le lire.`,
      icon: User,
      action: { label: 'Purger les métadonnées', route: '/outils/purge-adn' },
    });
    score -= 25;
  } else {
    checks.push({ label: 'Auteur', status: 'ok', message: 'Champ auteur vide.', icon: User });
  }

  const creator = data.metadata['Créé avec'];
  if (creator && creator.trim()) {
    checks.push({
      label: 'Logiciel source visible',
      status: 'warning',
      message: `Créé avec « ${creator} » : cela renseigne sur votre environnement de travail.`,
      icon: FileWarning,
      action: { label: 'Purger les métadonnées', route: '/outils/purge-adn' },
    });
    score -= 15;
  } else {
    checks.push({ label: 'Logiciel source', status: 'ok', message: 'Non renseigné.', icon: FileWarning });
  }

  const producer = data.metadata['Producteur'];
  if (producer && producer.trim() && producer !== 'DocuSûr') {
    checks.push({
      label: 'Producteur visible',
      status: 'warning',
      message: `Producteur : « ${producer} ».`,
      icon: Fingerprint,
      action: { label: 'Purger les métadonnées', route: '/outils/purge-adn' },
    });
    score -= 10;
  } else {
    checks.push({ label: 'Producteur', status: 'ok', message: 'Vide ou neutre.', icon: Fingerprint });
  }

  const pages = data.summary.pages;
  const words = data.summary.words;
  const wordsPerPage = pages > 0 ? words / pages : 0;
  if (wordsPerPage < 50 && pages > 3) {
    checks.push({
      label: 'Peu de texte par page',
      status: 'warning',
      message: 'Le document est peut-être composé d’images (scan) : il pourrait être allégé, ou rendu lisible par OCR.',
      icon: Gauge,
      action: { label: 'Compresser le PDF', route: '/outils/compresser' },
    });
    score -= 10;
  } else {
    checks.push({
      label: 'Densité de texte',
      status: 'ok',
      message: words > 0 ? 'Du texte a pu être extrait du document.' : 'Trop peu de pages pour conclure.',
      icon: Gauge,
    });
  }

  if (data.summary.sectionsCount <= 1 && pages > 5) {
    checks.push({
      label: 'Structure de titres',
      status: 'warning',
      message: 'Aucun titre repéré : la navigation peut être difficile avec un lecteur d’écran. Ce contrôle est une estimation.',
      icon: Eye,
    });
    score -= 15;
  } else {
    checks.push({ label: 'Structure de titres', status: 'ok', message: 'Des titres ont été repérés (estimation).', icon: Eye });
  }

  const creationDate = data.metadata['Date de création'];
  if (creationDate && creationDate !== '01/01/1970') {
    checks.push({
      label: 'Date de création visible',
      status: 'warning',
      message: `Date enregistrée : ${creationDate}.`,
      icon: Calendar,
      action: { label: 'Purger les métadonnées', route: '/outils/purge-adn' },
    });
    score -= 5;
  } else {
    checks.push({ label: 'Dates', status: 'ok', message: 'Aucune date de création enregistrée.', icon: Calendar });
  }

  return { score: Math.max(0, score), checks };
}

// Jetons de la charte uniquement : lisibles en clair comme en sombre.
const statusColors = {
  ok: 'text-emerald',
  warning: 'text-primary',
  danger: 'text-destructive',
};

const statusBg = {
  ok: 'bg-emerald/10',
  warning: 'bg-primary/10',
  danger: 'bg-destructive/10',
};

const statusLabel = {
  ok: 'Rien à signaler',
  warning: 'À vérifier',
  danger: 'À corriger',
};

type View = 'tree' | 'security' | 'json';

const VIEWS: { id: View; label: string; icon: typeof Layers }[] = [
  { id: 'tree', label: 'Arborescence', icon: Layers },
  { id: 'security', label: 'Traces et conseils', icon: ShieldAlert },
  { id: 'json', label: 'JSON', icon: Code },
];

function parseAnalysis(message: string | undefined): AnalysisData | null {
  try {
    const data = JSON.parse(message?.replace('__ANALYSIS_JSON__', '') || '{}') as AnalysisData;
    if (!data || !data.metadata || !data.summary || !Array.isArray(data.sections)) return null;
    return data;
  } catch {
    return null;
  }
}

export const AnalysisResultView = ({ result, onReset }: Props) => {
  const [view, setView] = useState<View>('tree');
  const [copied, setCopied] = useState<'idle' | 'done' | 'error'>('idle');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    headingRef.current?.focus();
    return () => { alive.current = false; };
  }, []);

  const data = parseAnalysis(result.message);
  const report = result.files[0];

  // Rapport illisible : on garde une sortie (téléchargement, retour) plutôt qu'un écran vide.
  if (!data) {
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-border bg-card p-6 text-center sm:p-8">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl outline-none">Analyse terminée, affichage impossible</h2>
        <p className="text-sm text-muted-foreground">Le rapport n'a pas pu être mis en forme à l'écran. Vous pouvez tout de même le télécharger.</p>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          {report && (
            <button type="button" onClick={() => downloadBlob(report.blob, report.filename)} className="btn btn-md btn-primary">
              <Download className="h-4 w-4" aria-hidden="true" /> Télécharger le rapport
            </button>
          )}
          <button type="button" onClick={onReset} className="btn btn-md btn-outline">Analyser un autre fichier</button>
        </div>
      </div>
    );
  }

  const { score, checks } = computeCompliance(data);
  const scoreColor = score >= 80 ? 'text-emerald' : score >= 50 ? 'text-primary' : 'text-destructive';
  const json = JSON.stringify(data, null, 2);

  const statCards = [
    { label: 'Pages', value: data.summary.pages.toLocaleString('fr-FR') },
    { label: 'Mots', value: data.summary.words.toLocaleString('fr-FR') },
    { label: 'Caractères', value: data.summary.characters.toLocaleString('fr-FR') },
    { label: 'Indice de traces', value: `${score} / 100` },
  ];

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(json);
      if (alive.current) setCopied('done');
    } catch {
      if (alive.current) setCopied('error');
    }
    window.setTimeout(() => { if (alive.current) setCopied('idle'); }, 2500);
  };

  return (
    <div className="fade-up space-y-6">
      <h2 ref={headingRef} tabIndex={-1} className="text-xl outline-none">Résultat de l'analyse</h2>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statCards.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4 text-center">
            <dd className="font-display text-2xl font-bold text-navy">{stat.value}</dd>
            <dt className="mt-1 text-xs text-muted-foreground">{stat.label}</dt>
          </div>
        ))}
      </dl>

      <section aria-labelledby="analyse-meta" className="space-y-3 rounded-xl border border-border bg-card p-5">
        <h3 id="analyse-meta" className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-trust-blue" aria-hidden="true" /> Métadonnées
        </h3>
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Object.entries(data.metadata).map(([key, val]) => {
            const Icon = metaIcons[key] || Hash;
            return (
              <div key={key} className="flex min-w-0 items-start gap-2 text-sm">
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <dt className="shrink-0 text-muted-foreground">{key} :</dt>
                <dd className="min-w-0 break-words font-medium text-foreground">{val || '—'}</dd>
              </div>
            );
          })}
        </dl>
      </section>

      <div role="group" aria-label="Vue du rapport" className="flex flex-wrap gap-2">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
              view === id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:border-primary hover:text-primary'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {view === 'tree' && (
        data.sections.length > 0 ? (
          <ul className="space-y-1 rounded-xl border border-border bg-card p-3 sm:p-5" aria-label="Sections détectées">
            {data.sections.map((sec, i) => (
              <li key={i} className={`flex items-center gap-2 rounded-lg px-3 py-2 ${sec.level === 2 ? 'ml-4 sm:ml-6' : ''}`}>
                <ChevronRight className={`h-3.5 w-3.5 shrink-0 ${sec.level === 1 ? 'text-trust-blue' : 'text-muted-foreground'}`} aria-hidden="true" />
                <span className={`min-w-0 break-words text-sm ${sec.level === 1 ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                  {sec.title}
                </span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  p. {sec.page} · {sec.wordCount.toLocaleString('fr-FR')} mots
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            Aucune section n'a été repérée dans ce document.
          </p>
        )
      )}

      {view === 'security' && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl bg-secondary p-6 text-center">
            <p className="eyebrow">Indice de traces</p>
            <p className={`font-display text-5xl font-extrabold ${scoreColor}`}>
              {score}<span className="text-2xl text-muted-foreground"> / 100</span>
            </p>
            <p className="text-sm text-foreground">
              {score >= 80 ? 'Peu de traces repérées par ces contrôles.' :
               score >= 50 ? 'Quelques informations visibles dans les métadonnées.' :
               'Plusieurs informations identifiantes sont visibles dans les métadonnées.'}
            </p>
            <p className="mx-auto max-w-md text-xs text-muted-foreground">
              Indice indicatif, calculé à partir des six contrôles ci-dessous. Ce n'est pas un audit de sécurité : le contenu des pages n'est pas évalué.
            </p>
          </div>

          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {checks.map((check) => (
              <li key={check.label} className="flex flex-wrap items-start gap-3 p-4">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${statusBg[check.status]}`}>
                  {check.status === 'ok' ? (
                    <ShieldCheck className="h-4 w-4 text-emerald" aria-hidden="true" />
                  ) : check.status === 'warning' ? (
                    <AlertTriangle className="h-4 w-4 text-primary" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1 basis-48">
                  <p className={`text-sm font-semibold ${statusColors[check.status]}`}>
                    {check.label} <span className="font-normal text-muted-foreground">— {statusLabel[check.status]}</span>
                  </p>
                  <p className="mt-0.5 break-words text-xs text-muted-foreground">{check.message}</p>
                </div>
                {check.action && (
                  <Link
                    to={check.action.route}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {check.action.label} <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === 'json' && (
        <div className="space-y-2">
          <div className="flex items-center justify-end gap-3">
            <span className="text-xs text-muted-foreground" role="status" aria-live="polite">
              {copied === 'done' ? 'Copié dans le presse-papiers.' : copied === 'error' ? 'Copie refusée par le navigateur.' : ''}
            </span>
            <button type="button" onClick={copyJson} className="btn btn-soft h-11 px-4 text-sm">
              {copied === 'done' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              Copier le JSON
            </button>
          </div>
          {/* tabIndex : zone défilante atteignable au clavier */}
          <pre tabIndex={0} aria-label="Rapport au format JSON" className="max-h-96 overflow-auto rounded-xl border border-border bg-card p-5 font-mono text-xs text-foreground">
            {json}
          </pre>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {report && (
          <button type="button" onClick={() => downloadBlob(report.blob, report.filename)} className="btn btn-md btn-primary flex-1">
            <Download className="h-4 w-4" aria-hidden="true" /> Télécharger le rapport JSON
          </button>
        )}
        <button type="button" onClick={onReset} className="btn btn-md btn-outline">
          Analyser un autre fichier
        </button>
      </div>
    </div>
  );
};
