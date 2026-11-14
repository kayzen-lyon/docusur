import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, MAX_TOTAL_BYTES, checkFileSizes } from '@/lib/pdf/shared';
import { maxFilesOf } from '@/lib/ux/file-intake';
import { buildFaq, describeFileCount, limitsSentence } from '@/lib/ux/tool-help';
import { isFreePlan, planBlockFor, yearlySavingPercent } from './limits';
import { PLAN_LIMITS, PREMIUM_ONLY_TOOLS, PRICES, TECHNICAL_LIMITS, effectiveLimits, isPremiumOnlyTool } from './plans';

const MB = 1024 * 1024;
const OFF = { enabled: false, premium: false };
const FREE = { enabled: true, premium: false };
const PREMIUM = { enabled: true, premium: true };
const free = PLAN_LIMITS.free;

const file = (name: string, size: number) => ({ name, size });
const many = (count: number, size = MB) => Array.from({ length: count }, (_, i) => file(`f${i + 1}.pdf`, size));

describe('plafonds effectifs', () => {
  it("n'applique que les limites techniques quand l'offre est désactivée ou la licence active", () => {
    expect(effectiveLimits(OFF)).toBe(TECHNICAL_LIMITS);
    expect(effectiveLimits(PREMIUM)).toBe(TECHNICAL_LIMITS);
    expect(effectiveLimits({ enabled: false, premium: true })).toBe(TECHNICAL_LIMITS);
    expect(effectiveLimits(FREE)).toBe(free);
    expect(isFreePlan(OFF)).toBe(false);
    expect(isFreePlan(PREMIUM)).toBe(false);
    expect(isFreePlan(FREE)).toBe(true);
  });

  it('garde une source unique pour les limites techniques', () => {
    expect(MAX_FILE_BYTES).toBe(TECHNICAL_LIMITS.maxFileBytes);
    expect(MAX_TOTAL_BYTES).toBe(TECHNICAL_LIMITS.maxTotalBytes);
    expect(checkFileSizes([file('a.pdf', free.maxFileBytes + 1)])).toBeNull();
    expect(checkFileSizes([file('a.pdf', free.maxFileBytes + 1)], free)).toContain('a.pdf');
    expect(maxFilesOf({ accept: '.pdf', multiple: true, maxFiles: 500 })).toBe(TECHNICAL_LIMITS.maxFilesPerTask);
    expect(maxFilesOf({ accept: '.pdf', multiple: true, maxFiles: 20 })).toBe(20);
  });
});

describe('planBlockFor', () => {
  it("ne bloque jamais quand l'offre est désactivée, même l'outil réservé et les gros fichiers", () => {
    const heavy = [file('gros.pdf', TECHNICAL_LIMITS.maxFileBytes), ...many(40)];
    expect(planBlockFor('ocr', heavy, OFF)).toBeNull();
    expect(planBlockFor('fusionner', heavy, OFF)).toBeNull();
  });

  it('ne bloque jamais un abonné Premium', () => {
    expect(planBlockFor('ocr', [file('scan.pdf', 200 * MB)], PREMIUM)).toBeNull();
    expect(planBlockFor('fusionner', many(50, 5 * MB), PREMIUM)).toBeNull();
  });

  it("réserve l'OCR à Premium, avant même tout dépôt de fichier", () => {
    expect(PREMIUM_ONLY_TOOLS).toContain('ocr');
    expect(isPremiumOnlyTool('ocr')).toBe(true);
    const block = planBlockFor('ocr', [], FREE, 'OCR');
    expect(block?.kind).toBe('premium-tool');
    expect(block?.message).toContain('« OCR »');
    expect(block?.message).toContain('gratuitement');
    expect(planBlockFor('fusionner', [], FREE)).toBeNull();
  });

  it('laisse passer une opération exactement aux plafonds gratuits', () => {
    expect(planBlockFor('fusionner', [file('a.pdf', free.maxFileBytes), file('b.pdf', free.maxTotalBytes - free.maxFileBytes)], FREE)).toBeNull();
    expect(planBlockFor('fusionner', many(free.maxFilesPerTask), FREE)).toBeNull();
  });

  it('nomme le fichier trop lourd et les deux plafonds', () => {
    const block = planBlockFor('compresser', [file('rapport.pdf', free.maxFileBytes + MB)], FREE);
    expect(block?.kind).toBe('file-size');
    expect(block?.message).toContain("L'offre gratuite accepte jusqu'à 50 Mo par fichier");
    expect(block?.message).toContain('« rapport.pdf » pèse 51 Mo');
    expect(block?.message).toContain('300 Mo');
  });

  it('signale le poids total', () => {
    const block = planBlockFor('fusionner', many(3, 40 * MB), FREE);
    expect(block?.kind).toBe('total-size');
    expect(block?.message).toContain('100 Mo au total');
    expect(block?.message).toContain('120 Mo');
  });

  it('signale le nombre de fichiers et combien en retirer', () => {
    const block = planBlockFor('fusionner', many(free.maxFilesPerTask + 4), FREE);
    expect(block?.kind).toBe('file-count');
    expect(block?.message).toContain(`jusqu'à ${free.maxFilesPerTask} fichiers`);
    expect(block?.message).toContain('Retirez-en 4');
  });

  it("ne promet pas Premium pour un fichier que le navigateur ne peut pas traiter", () => {
    expect(planBlockFor('compresser', [file('enorme.pdf', TECHNICAL_LIMITS.maxFileBytes + 1)], FREE)).toBeNull();
    expect(checkFileSizes([file('enorme.pdf', TECHNICAL_LIMITS.maxFileBytes + 1)])).toContain('enorme.pdf');
    expect(planBlockFor('fusionner', many(7, 90 * MB), FREE)).toBeNull();
  });
});

describe("textes d'aide selon l'offre", () => {
  const merge = { accept: '.pdf', multiple: true, minFiles: 2, maxFiles: 20, available: true };

  it("annonce les plafonds de l'offre en cours", () => {
    expect(limitsSentence()).toBe('300 Mo par fichier et 600 Mo au total');
    expect(limitsSentence(free)).toBe('50 Mo par fichier et 100 Mo au total');
    expect(describeFileCount(merge)).toBe('de 2 à 20 fichiers');
    expect(describeFileCount(merge, free.maxFilesPerTask)).toBe('de 2 à 10 fichiers');
    expect(describeFileCount({ ...merge, maxFiles: 2 }, free.maxFilesPerTask)).toBe('2 fichiers');
  });

  it('donne les deux plafonds de taille en offre gratuite, un seul sinon', () => {
    const answer = (plan?: Parameters<typeof buildFaq>[1]) =>
      buildFaq(merge, plan).find((entry) => entry.question === 'Quelle est la taille maximale ?')?.answer;
    expect(answer()).toBe('300 Mo par fichier et 600 Mo au total. Au-delà, le navigateur manque de mémoire.');
    expect(answer({ limits: free, free: true })).toContain("Avec l'offre gratuite : 50 Mo par fichier");
    expect(answer({ limits: free, free: true })).toContain('Avec Premium : 300 Mo par fichier');
  });
});

describe('prix', () => {
  it("calcule l'économie de la formule annuelle à partir des prix de plans.ts", () => {
    const expected = Math.round((1 - PRICES.yearly.amount / (PRICES.monthly.amount * 12)) * 100);
    expect(yearlySavingPercent(PRICES.monthly.amount, PRICES.yearly.amount)).toBe(expected);
    expect(PRICES.yearly.perMonth * 12).toBe(PRICES.yearly.amount);
    expect(yearlySavingPercent(10, 120)).toBe(0);
    expect(yearlySavingPercent(0, 10)).toBe(0);
  });
});
