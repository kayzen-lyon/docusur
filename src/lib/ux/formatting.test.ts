import { describe, expect, it } from 'vitest';
import { formatFileSize } from '@/lib/pdf/download';
import { MAX_AGE_MS, partitionByAge } from '@/lib/session-history';
import { renameKeepingExtension, sanitizeBaseName, splitFilename, uniqueNames } from './filename';
import { formatRelativeTime } from './relative-time';
import { formatPercentChange, summarizeSizeChange, totalSize } from './size-summary';

const KO = 1024;
const MO = 1024 * 1024;

describe('formatFileSize', () => {
  it('écrit les tailles à la française', () => {
    expect(formatFileSize(0)).toBe('0 o');
    expect(formatFileSize(512)).toBe('512 o');
    expect(formatFileSize(1536)).toBe('1,5 Ko');
    expect(formatFileSize(2 * MO)).toBe('2 Mo');
    expect(formatFileSize(300 * MO)).toBe('300 Mo');
    expect(formatFileSize(1.25 * 1024 * MO)).toBe('1,3 Go');
  });
  it('résiste aux valeurs invalides', () => {
    expect(formatFileSize(-5)).toBe('0 o');
    expect(formatFileSize(Number.NaN)).toBe('0 o');
  });
});

describe('summarizeSizeChange', () => {
  it('résume une compression', () => {
    const summary = summarizeSizeChange([{ name: 'a.pdf', size: 2 * MO }], [{ name: 'a_compressé.pdf', size: MO }]);
    expect(summary).toMatchObject({ percent: -50, direction: 'smaller' });
    expect(summary?.label).toBe('2 Mo → 1 Mo (−50 %)');
  });
  it('additionne les entrées d’une fusion', () => {
    const summary = summarizeSizeChange(
      [{ name: 'a.pdf', size: MO }, { name: 'b.PDF', size: MO }],
      [{ name: 'fusion.pdf', size: 2.2 * MO }],
    );
    expect(summary?.before).toBe(2 * MO);
    expect(summary?.direction).toBe('larger');
    expect(summary?.label).toContain('+10 %');
  });
  it('traite jpg et jpeg comme un même type', () => {
    expect(summarizeSizeChange([{ name: 'p.jpeg', size: 400 * KO }], [{ name: 'p.jpg', size: 400 * KO }])?.label)
      .toBe('400 Ko → 400 Ko (taille identique)');
  });
  it('ne compare pas ce qui n’est pas comparable', () => {
    expect(summarizeSizeChange([{ name: 'a.pdf', size: MO }], [{ name: 'a.jpg', size: MO }])).toBeNull();
    expect(summarizeSizeChange([{ name: 'a.pdf', size: MO }], [{ name: '1.pdf', size: 1 }, { name: '2.pdf', size: 1 }])).toBeNull();
    expect(summarizeSizeChange([], [{ name: 'qr.png', size: 10 }])).toBeNull();
    expect(summarizeSizeChange([{ name: 'vide.pdf', size: 0 }], [{ name: 'x.pdf', size: 10 }])).toBeNull();
  });
  it('formatPercentChange et totalSize', () => {
    expect(formatPercentChange(200, 92)).toBe('−54 %');
    expect(formatPercentChange(100, 112)).toBe('+12 %');
    expect(formatPercentChange(0, 10)).toBe('');
    expect(totalSize([{ size: 3 }, { size: 4 }])).toBe(7);
  });
});

describe('noms de fichiers', () => {
  it('sépare le nom et l’extension', () => {
    expect(splitFilename('rapport.final.pdf')).toEqual({ base: 'rapport.final', ext: '.pdf' });
    expect(splitFilename('sans-extension')).toEqual({ base: 'sans-extension', ext: '' });
    expect(splitFilename('.cache')).toEqual({ base: '.cache', ext: '' });
  });
  it('nettoie les caractères interdits', () => {
    expect(sanitizeBaseName('  devis: client/2026?  ')).toBe('devis- client-2026-');
    expect(sanitizeBaseName('...')).toBe('');
    expect(sanitizeBaseName('a'.repeat(300))).toHaveLength(120);
  });
  it('renomme en conservant l’extension d’origine', () => {
    expect(renameKeepingExtension('resultat.pdf', 'Contrat signé')).toBe('Contrat signé.pdf');
    expect(renameKeepingExtension('resultat.pdf', 'contrat.PDF')).toBe('contrat.pdf');
    expect(renameKeepingExtension('resultat.pdf', 'photo.jpg')).toBe('photo.jpg.pdf');
    expect(renameKeepingExtension('resultat.pdf', '   ')).toBe('resultat.pdf');
    expect(renameKeepingExtension('resultat.pdf', '///')).toBe('---.pdf');
  });
  it('rend les noms uniques pour une archive', () => {
    expect(uniqueNames(['p.jpg', 'p.jpg', 'P.JPG', 'q.jpg'])).toEqual(['p.jpg', 'p (2).jpg', 'P (3).JPG', 'q.jpg']);
  });
});

describe('formatRelativeTime', () => {
  const now = Date.UTC(2026, 10, 14, 12, 0, 0);
  it('exprime les durées récentes', () => {
    expect(formatRelativeTime(now - 5_000, now)).toBe("À l'instant");
    expect(formatRelativeTime(now - 12 * 60_000, now)).toBe('Il y a 12 min');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('Il y a 3 h');
  });
  it('ne renvoie jamais de durée négative', () => {
    expect(formatRelativeTime(now + 60_000, now)).toBe("À l'instant");
  });
});

describe('partitionByAge (historique d’une heure)', () => {
  it('sépare les entrées de plus d’une heure', () => {
    const now = 10 * MAX_AGE_MS;
    const entries = [
      { id: 'recent', timestamp: now - 60_000 },
      { id: 'limite', timestamp: now - MAX_AGE_MS },
      { id: 'vieux', timestamp: now - MAX_AGE_MS - 1 },
    ];
    const { fresh, expired } = partitionByAge(entries, now);
    expect(fresh.map((entry) => entry.id)).toEqual(['recent', 'limite']);
    expect(expired.map((entry) => entry.id)).toEqual(['vieux']);
  });
});
