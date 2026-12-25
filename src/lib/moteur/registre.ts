// Choix du moteur : Rust dans l'application Windows, WebAssembly ailleurs.
import { isDesktopApp } from '@/lib/native';
import type { ProcessedResult, ProcessorFn } from '@/lib/pdf/types';

/** Comme `ProcessorFn` ; `null` : ce fichier-là revient à la version du site. */
export type OutilNatif = (...args: Parameters<ProcessorFn>) => Promise<ProcessedResult | null>;

/**
 * Outils confiés au moteur Rust : à résultat équivalent, il y est plus rapide.
 * Mesures : docs/superpowers/specs/2026-12-25-application-windows-tauri-design.md
 */
export const IDS_NATIFS = ['diviser', 'extraire-pages', 'compresser', 'pdf-jpg', 'censurer', 'ocr'] as const;

export const estNatif = (id: string): boolean => isDesktopApp() && (IDS_NATIFS as readonly string[]).includes(id);

/**
 * Une panne du moteur lui-même ne prive pas de l'outil : la version du site
 * prend le relais. Un refus (mot de passe, fichier illisible…) est transmis.
 */
const estUnePanne = (erreur: unknown): boolean =>
  erreur instanceof Error && erreur.name === 'ErreurMoteur' && (erreur as Error & { code?: string }).code === 'interne';

function confier(id: string, duSite: ProcessorFn): ProcessorFn {
  return async (files, onProgress, options, signal) => {
    try {
      const { outilsNatifs } = await import('./natif');
      const resultat = await outilsNatifs[id](files, onProgress, options, signal);
      if (resultat) return resultat;
    } catch (erreur) {
      if (!estUnePanne(erreur)) throw erreur;
      console.warn(`Moteur natif en échec pour « ${id} », reprise par la version du site.`, erreur);
    }
    return duSite(files, onProgress, options, signal);
  };
}

/** Le registre tel quel sur le site ; outils natifs substitués dans l'application Windows. */
export function avecMoteurNatif(registre: Record<string, ProcessorFn>): Record<string, ProcessorFn> {
  if (!isDesktopApp()) return registre;
  const natifs = IDS_NATIFS.map((id) => [id, confier(id, registre[id])] as const);
  return { ...registre, ...Object.fromEntries(natifs) };
}
