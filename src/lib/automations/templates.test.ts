import { describe, expect, it } from 'vitest';
import { validateRecipe } from './recipe';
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
});
