import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Trash2, X, ShieldCheck, FileText } from 'lucide-react';
import {
  clearHistory, getRecentHistory, installHistoryAutoPurge, partitionByAge, type HistoryEntry,
} from '@/lib/session-history';
import { tools } from '@/constants/tools';
import { formatFileSize } from '@/lib/pdf/download';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { categoryStyle } from '@/lib/ux/category-style';
import { formatClockTime, formatRelativeTime } from '@/lib/ux/relative-time';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const SessionHistory = ({ open, onClose }: Props) => {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [clearError, setClearError] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Ce composant est monté en permanence par l'en-tête : il porte la purge
  // automatique des entrées de plus d'une heure (onglet masqué, fermé, ou
  // toutes les cinq minutes).
  useEffect(() => installHistoryAutoPurge(), []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setConfirming(false);
    setClearError(false);
    setAnnouncement('');
    setNow(Date.now());
    // Sans IndexedDB (navigation privée stricte), on affiche une liste vide
    // plutôt qu'un chargement sans fin.
    getRecentHistory()
      .then((list) => { if (!cancelled) setEntries(list); })
      .catch(() => { if (!cancelled) setEntries([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open]);

  // Les durées relatives avancent, et une entrée qui atteint une heure
  // disparaît de la liste même si le tiroir reste ouvert.
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      setEntries((list) => {
        const { fresh } = partitionByAge(list, current);
        return fresh.length === list.length ? list : fresh;
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [open]);

  // Fermeture au clavier (Échap) et page figée derrière le tiroir.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  // Focus enfermé dans le tiroir, posé sur « Fermer » à l'ouverture, rendu
  // au bouton d'origine à la fermeture.
  useFocusTrap(panelRef, open, closeRef);

  const handleClear = async () => {
    try {
      await clearHistory();
      setEntries([]);
      setConfirming(false);
      setClearError(false);
      setAnnouncement('Historique effacé.');
      closeRef.current?.focus();
    } catch {
      setClearError(true);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-navy-deep/40 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="historique-titre"
            aria-describedby="historique-description"
            tabIndex={-1}
            className="fixed right-0 top-0 z-[70] flex h-full w-full max-w-sm flex-col border-l border-border bg-card shadow-e4 outline-none"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-trust-blue" aria-hidden="true" />
                <h2 id="historique-titre" className="text-lg">Historique récent</h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Fermer l'historique"
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div id="historique-description" className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-emerald/20 bg-emerald/5 px-3 py-2 sm:mx-5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">
                Conservé une heure sur cet appareil, jamais envoyé. Seuls le nom et la taille des fichiers sont notés, pas leur contenu.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {loading ? (
                <div className="flex items-center justify-center py-16" role="status">
                  <span className="sr-only">Chargement de l'historique…</span>
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-trust-blue border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
                </div>
              ) : entries.length === 0 ? (
                <div className="space-y-3 py-14 text-center">
                  <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" aria-hidden="true" />
                  <p className="text-sm font-semibold text-foreground">Aucun fichier traité depuis une heure</p>
                  <p className="mx-auto max-w-[16rem] text-xs text-muted-foreground">
                    Les fichiers que vous traitez apparaissent ici pendant une heure, pour rouvrir rapidement le même outil.
                  </p>
                  <Link to="/outils" onClick={onClose} className="btn btn-md btn-soft">
                    Parcourir les outils
                  </Link>
                </div>
              ) : (
                <ul className="space-y-2" aria-label="Fichiers traités récemment">
                  {entries.map((entry) => {
                    const tool = tools.find((t) => t.id === entry.toolId);
                    const style = categoryStyle(tool?.category);
                    return (
                      <li key={entry.id}>
                        <Link
                          to={`/outils/${entry.toolId}`}
                          onClick={onClose}
                          aria-label={`${entry.fileName}, traité avec ${entry.toolName}, ${formatRelativeTime(entry.timestamp, now).toLowerCase()}. Rouvrir l'outil.`}
                          className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-primary/40 hover:bg-secondary/60"
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.tint} ${style.text}`}>
                            {tool ? <tool.icon className="h-4 w-4" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">{entry.fileName}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {entry.toolName} · {formatFileSize(entry.fileSize)}
                            </span>
                          </span>
                          <time
                            dateTime={new Date(entry.timestamp).toISOString()}
                            title={formatClockTime(entry.timestamp)}
                            className="shrink-0 text-xs text-muted-foreground"
                          >
                            {formatRelativeTime(entry.timestamp, now)}
                          </time>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

            {entries.length > 0 && (
              <div className="space-y-2 border-t border-border p-4 sm:p-5">
                {confirming ? (
                  <div role="group" aria-label="Confirmer l'effacement de l'historique" className="space-y-2">
                    <p className="text-sm text-foreground">
                      Effacer les {entries.length > 1 ? `${entries.length} entrées` : 'entrées'} de l'historique ? Cette action est définitive.
                    </p>
                    <div className="flex gap-2">
                      <button type="button" onClick={handleClear} autoFocus className="btn btn-md flex-1 bg-destructive text-destructive-foreground">
                        Oui, effacer
                      </button>
                      <button type="button" onClick={() => setConfirming(false)} className="btn btn-md btn-outline flex-1">
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="btn btn-md w-full border border-destructive/40 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Tout effacer
                  </button>
                )}
                {clearError && (
                  <p role="alert" className="text-sm text-destructive">
                    L'historique n'a pas pu être effacé. Réessayez, ou effacez les données du site dans les réglages du navigateur.
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
