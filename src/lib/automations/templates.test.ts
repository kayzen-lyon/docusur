import { describe, expect, it } from 'vitest';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ProcessorFn } from '@/lib/pdf/types';
import { validateRecipe } from './recipe';
import { runRecipe } from './runner';
import { TEMPLATES } from './templates';

describe('TEMPLATES', () => {
  it('propose les trois modèles de la spec, avec leurs étapes', () => {
    expect(TEMPLATES.map((t) => [t.name, t.recipe.steps.map((s) => s.toolId)])).toEqual([
      ['Préparer pour envoi', ['compresser', 'purge-adn', 'proteger']],
      ['Dossier numéroté', ['fusionner', 'numeros', 'filigrane']],
      ['Anonymiser un document', ['anonymiser-rgpd', 'purge-adn']],
    ]);
  });

  it.each(TEMPLATES.map((t) => [t.name, t] as const))('« %s » passe la validation', (_name, template) => {
    expect(validateRecipe({ ...template.recipe, id: 'x', createdAt: 0, lastUsedAt: 0 })).toEqual([]);
  });

  it('chaque modèle a un identifiant unique et une description', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(TEMPLATES.every((t) => t.description.length > 0)).toBe(true);
  });

  // Mode proposé par défaut par le lanceur : « ensemble » quand la 1re étape accepte plusieurs fichiers.
  it.each(TEMPLATES.map((t) => [t.name, t] as const))(
    '« %s » s’exécute sans échec avec le mode par défaut et le nombre minimal de fichiers',
    async (_name, template) => {
      const first = toolConfigs[template.recipe.steps[0].toolId];
      const mode = first.multiple ? 'together' : 'separate';
      const count = Math.max(1, first.minFiles ?? 1);
      const files = Array.from({ length: count }, (_, i) => new File(['x'], `f${i}.pdf`, { type: 'application/pdf' }));
      const echo: ProcessorFn = async () => ({ files: [{ filename: 'sortie.pdf', blob: new Blob(['y'], { type: 'application/pdf' }) }] });
      const registry = Object.fromEntries(template.recipe.steps.map((s) => [s.toolId, echo]));
      const report = await runRecipe({ ...template.recipe, id: 'x', createdAt: 0, lastUsedAt: 0 }, files, mode, {}, { registry });
      expect(report.outcomes.every((o) => 'files' in o)).toBe(true);
    },
  );

  it('« Dossier numéroté » échoue en mode séparé : le lanceur doit donc proposer « ensemble »', async () => {
    const template = TEMPLATES.find((t) => t.id === 'dossier-numerote')!;
    const files = [new File(['x'], 'a.pdf'), new File(['x'], 'b.pdf')];
    const echo: ProcessorFn = async () => ({ files: [{ filename: 's.pdf', blob: new Blob(['y']) }] });
    const registry = Object.fromEntries(template.recipe.steps.map((s) => [s.toolId, echo]));
    const report = await runRecipe({ ...template.recipe, id: 'x', createdAt: 0, lastUsedAt: 0 }, files, 'separate', {}, { registry });
    expect(report.outcomes.every((o) => 'failure' in o)).toBe(true);
  });
});
