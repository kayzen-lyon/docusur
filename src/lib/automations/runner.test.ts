import { describe, it, expect, vi } from 'vitest';
import { runRecipe, type RunProgress } from './runner';
import type { Recipe } from './types';
import type { ProcessorFn } from '@/lib/pdf/types';

const pdf = (name: string) => new File(['x'], name, { type: 'application/pdf' });
const out = (filename: string) => ({ blob: new Blob(['y'], { type: 'application/pdf' }), filename });

function recipe(...toolIds: string[]): Recipe {
  return {
    id: 'r', name: 'Test', input: '.pdf', createdAt: 0, lastUsedAt: 0,
    steps: toolIds.map((toolId) => ({ toolId, options: { niveau: 'a' } })),
  };
}

// compresser et diviser : multiple:false ; fusionner : multiple:true, minFiles 2, maxFiles 20.
describe('runRecipe', () => {
  it('mode separate : un résultat par fichier, options fusionnées avec les secrets', async () => {
    const compress = vi.fn<ProcessorFn>(async (files) => ({ files: [out(`c-${files[0].name}`)] }));
    const split = vi.fn<ProcessorFn>(async (files) => ({ files: [out(`s-${files[0].name}`)] }));
    const report = await runRecipe(
      recipe('compresser', 'diviser'), [pdf('a.pdf'), pdf('b.pdf')], 'separate',
      { 1: { motdepasse: 'secret' } },
      { registry: { compresser: compress, diviser: split } },
    );
    expect(report.cancelled).toBe(false);
    expect(report.outcomes).toHaveLength(2);
    expect(report.outcomes[0]).toMatchObject({ source: 'a.pdf' });
    expect(compress.mock.calls[0][2]).toEqual({ niveau: 'a' });
    expect(split.mock.calls[0][2]).toEqual({ niveau: 'a', motdepasse: 'secret' });
    const first = report.outcomes[0];
    expect('files' in first && first.files[0].filename).toBe('s-c-a.pdf');
  });

  it('éclatement : étape multiple:false appelée une fois par fichier', async () => {
    const burst: ProcessorFn = async () => ({ files: [out('p1.pdf'), out('p2.pdf'), out('p3.pdf')] });
    const compress = vi.fn<ProcessorFn>(async (files) => ({ files: [out(`c-${files[0].name}`)] }));
    const report = await runRecipe(recipe('diviser', 'compresser'), [pdf('a.pdf')], 'separate', {},
      { registry: { diviser: burst, compresser: compress } });
    expect(compress).toHaveBeenCalledTimes(3);
    const o = report.outcomes[0];
    expect('files' in o && o.files.map((f) => f.filename)).toEqual(['c-p1.pdf', 'c-p2.pdf', 'c-p3.pdf']);
  });

  it('éclatement : étape multiple:true appelée une fois avec tous les fichiers', async () => {
    const burst: ProcessorFn = async () => ({ files: [out('p1.pdf'), out('p2.pdf'), out('p3.pdf')] });
    const merge = vi.fn<ProcessorFn>(async () => ({ files: [out('fusion.pdf')] }));
    await runRecipe(recipe('diviser', 'fusionner'), [pdf('a.pdf')], 'separate', {},
      { registry: { diviser: burst, fusionner: merge } });
    expect(merge).toHaveBeenCalledTimes(1);
    expect(merge.mock.calls[0][0]).toHaveLength(3);
  });

  it('maxFiles dépassé : échec à cette étape, message avec outil et nombre attendu', async () => {
    const merge = vi.fn<ProcessorFn>(async () => ({ files: [out('f.pdf')] }));
    // fusionner exige au moins 2 fichiers : un seul fichier échoue avant tout appel.
    const report = await runRecipe(recipe('fusionner'), [pdf('a.pdf')], 'separate', {},
      { registry: { fusionner: merge } });
    expect(merge).not.toHaveBeenCalled();
    const o = report.outcomes[0];
    expect('failure' in o && o.failure.stepIndex).toBe(0);
    expect('failure' in o && o.failure.message).toMatch(/Fusionner PDF/);
    expect('failure' in o && o.failure.message).toMatch(/2/);
  });

  it('maxFiles dépassé en lot', async () => {
    const many = Array.from({ length: 21 }, (_, i) => pdf(`f${i}.pdf`));
    const merge = vi.fn<ProcessorFn>(async () => ({ files: [out('f.pdf')] }));
    const report = await runRecipe(recipe('fusionner'), many, 'together', {}, { registry: { fusionner: merge } });
    const o = report.outcomes[0];
    expect(o.source).toBe('lot');
    expect('failure' in o && o.failure.message).toMatch(/Fusionner PDF.*20/);
    expect(merge).not.toHaveBeenCalled();
  });

  it('mode separate : échec du 1er fichier seulement', async () => {
    const compress: ProcessorFn = async (files) => {
      if (files[0].name === 'a.pdf') throw new Error('PDF illisible');
      return { files: [out('ok.pdf')] };
    };
    const report = await runRecipe(recipe('compresser'), [pdf('a.pdf'), pdf('b.pdf')], 'separate', {},
      { registry: { compresser: compress } });
    const [a, b] = report.outcomes;
    expect('failure' in a && a.failure).toMatchObject({ stepIndex: 0, toolId: 'compresser', message: 'PDF illisible' });
    expect('files' in b).toBe(true);
  });

  it("une étape sans fichier produit : échec nommant l'étape", async () => {
    const empty: ProcessorFn = async () => ({ files: [] });
    const report = await runRecipe(recipe('compresser', 'diviser'), [pdf('a.pdf')], 'separate', {},
      { registry: { compresser: empty, diviser: async () => ({ files: [out('x.pdf')] }) } });
    const o = report.outcomes[0];
    expect('failure' in o && o.failure.stepIndex).toBe(0);
    expect('failure' in o && o.failure.message).toBe("L'étape 1 (Compresser PDF) n'a produit aucun fichier.");
  });

  it('noms uniques après éclatement et entre résultats', async () => {
    const burst: ProcessorFn = async () => ({ files: [out('compressé.pdf'), out('compressé.pdf'), out('compressé.pdf')] });
    const report = await runRecipe(recipe('diviser'), [pdf('a.pdf'), pdf('b.pdf')], 'separate', {},
      { registry: { diviser: burst } });
    const names = report.outcomes.flatMap((o) => ('files' in o ? o.files.map((f) => f.filename) : []));
    expect(names).toHaveLength(6);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(6);
    expect(names[0]).toBe('compressé.pdf');
  });

  it("annulation pendant l'étape 1 du 2e fichier : aucun résultat", async () => {
    const ctrl = new AbortController();
    const compress: ProcessorFn = async (files) => {
      if (files[0].name === 'b.pdf') ctrl.abort();
      return { files: [out(`c-${files[0].name}`)] };
    };
    const report = await runRecipe(recipe('compresser', 'diviser'), [pdf('a.pdf'), pdf('b.pdf')], 'separate', {},
      { signal: ctrl.signal, registry: { compresser: compress, diviser: async () => ({ files: [out('x.pdf')] }) } });
    expect(report).toEqual({ outcomes: [], cancelled: true });
  });

  it('déjà annulé : aucun appel', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const compress = vi.fn<ProcessorFn>();
    const report = await runRecipe(recipe('compresser'), [pdf('a.pdf')], 'separate', {},
      { signal: ctrl.signal, registry: { compresser: compress } });
    expect(compress).not.toHaveBeenCalled();
    expect(report).toEqual({ outcomes: [], cancelled: true });
  });

  it('progression croissante de 0 à 100 avec statut français', async () => {
    const seen: RunProgress[] = [];
    const compress: ProcessorFn = async (files, onProgress) => {
      onProgress(50); onProgress(100);
      return { files: [out(`c-${files[0].name}`)] };
    };
    await runRecipe(recipe('compresser', 'diviser'), [pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')], 'separate', {},
      { onProgress: (p) => seen.push(p), registry: { compresser: compress, diviser: async () => ({ files: [out('x.pdf')] }) } });
    const pcts = seen.map((p) => p.percent);
    expect(pcts[0]).toBe(0);
    expect(pcts[pcts.length - 1]).toBe(100);
    for (let i = 1; i < pcts.length; i++) expect(pcts[i]).toBeGreaterThanOrEqual(pcts[i - 1]);
    expect(seen.some((p) => p.status === 'Fichier 2/3 · Étape 1/2 · Compresser PDF')).toBe(true);
  });

  it('notes : messages des étapes, préfixés, sans les messages techniques « __ »', async () => {
    const compress: ProcessorFn = async (files) => ({ files: [out(`c-${files[0].name}`)], message: 'Aucune donnée trouvée.' });
    const split: ProcessorFn = async () => ({ files: [out('x.pdf')], message: '__interne' });
    const report = await runRecipe(recipe('compresser', 'diviser'), [pdf('a.pdf')], 'separate', {},
      { registry: { compresser: compress, diviser: split } });
    const o = report.outcomes[0];
    expect('notes' in o && o.notes).toEqual(['Étape 1 (Compresser PDF) : Aucune donnée trouvée.']);
  });

  it('notes : vide quand aucun message', async () => {
    const report = await runRecipe(recipe('compresser'), [pdf('a.pdf')], 'separate', {},
      { registry: { compresser: async () => ({ files: [out('x.pdf')] }) } });
    const o = report.outcomes[0];
    expect('notes' in o && o.notes).toEqual([]);
  });
});

describe('runRecipe en parallèle', () => {
  it("traite plusieurs fichiers à la fois et garde l'ordre des résultats", async () => {
    let active = 0;
    let peak = 0;
    const compress: ProcessorFn = async (files) => {
      peak = Math.max(peak, ++active);
      // Le premier fichier finit en dernier.
      await new Promise((r) => setTimeout(r, files[0].name === 'a.pdf' ? 30 : 5));
      active--;
      if (files[0].name === 'b.pdf') throw new Error('PDF illisible');
      return { files: [out(`c-${files[0].name}`)] };
    };
    const seen: number[] = [];
    const report = await runRecipe(recipe('compresser'), ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf'].map(pdf), 'separate', {},
      { concurrency: 2, registry: { compresser: compress }, onProgress: (p) => seen.push(p.percent) });
    expect(peak).toBe(2);
    expect(report.outcomes.map((o) => o.source)).toEqual(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']);
    expect(report.outcomes.map((o) => 'failure' in o)).toEqual([false, true, false, false]);
    expect(seen).toEqual([...seen].sort((x, y) => x - y));
    expect(seen.at(-1)).toBe(100);
  });

  it('annulation : aucun résultat et aucun nouveau fichier entamé', async () => {
    const ctrl = new AbortController();
    const compress = vi.fn<ProcessorFn>(async () => { ctrl.abort(); return { files: [out('x.pdf')] }; });
    const report = await runRecipe(recipe('compresser'), ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf'].map(pdf), 'separate', {},
      { concurrency: 2, signal: ctrl.signal, registry: { compresser: compress } });
    expect(report).toEqual({ outcomes: [], cancelled: true });
    expect(compress.mock.calls.length).toBeLessThanOrEqual(2);
  });
});
