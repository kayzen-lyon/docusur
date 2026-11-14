import { describe, expect, it } from 'vitest';
import { tools as realTools } from '@/constants/tools';
import { toolConfigs as realConfigs } from '@/lib/pdf/tool-config';
import { fixtureConfigs as toolConfigs, fixtureTools as tools } from './test-fixtures';
import { buildSearchIndex, editDistance, normalizeText, parseQuery, searchTools } from './search';

const index = buildSearchIndex(
  tools,
  Object.fromEntries(Object.entries(toolConfigs).map(([id, config]) => [id, config.accept])),
);
const ids = (query: string) => searchTools(index, query).map((tool) => tool.id);

describe('normalizeText', () => {
  it('retire accents, casse et ponctuation', () => {
    expect(normalizeText('  Réduire l’Œuvre : PDF ! ')).toBe('reduire l oeuvre pdf');
    expect(normalizeText('Édition')).toBe('edition');
  });
});

describe('parseQuery', () => {
  it('ignore les mots vides quand il reste autre chose', () => {
    expect(parseQuery('pdf en word').map((group) => group.term)).toEqual(['pdf', 'word']);
  });
  it('garde un mot vide s’il est seul', () => {
    expect(parseQuery('de').map((group) => group.term)).toEqual(['de']);
  });
  it('reconnaît une expression de plusieurs mots', () => {
    const groups = parseQuery('Mot de passe');
    expect(groups).toHaveLength(1);
    expect(groups[0].synonyms).toContain('proteger');
  });
  it('déclenche les synonymes dès le début du mot', () => {
    expect(parseQuery('redui')[0].synonyms).toContain('compresser');
  });
});

describe('editDistance', () => {
  it('compte les fautes et s’arrête au-delà du seuil', () => {
    expect(editDistance('compreser', 'compresser', 2)).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBe(2);
  });
});

describe('searchTools', () => {
  it('renvoie tous les outils pour une requête vide', () => {
    expect(ids('')).toHaveLength(tools.length);
    expect(ids('   ')).toHaveLength(tools.length);
  });
  it('est insensible aux accents et à la casse', () => {
    expect(ids('PROTEGER')[0]).toBe('proteger');
    expect(ids('protéger')[0]).toBe('proteger');
    expect(ids('deverrouiller')[0]).toBe('deverrouiller');
  });
  it('« réduire » mène à la compression', () => {
    expect(ids('réduire')[0]).toBe('compresser');
  });
  it('« joindre » mène à la fusion', () => {
    expect(ids('joindre')[0]).toBe('fusionner');
  });
  it('« mot de passe » mène à protéger, puis déverrouiller', () => {
    const found = ids('mot de passe');
    expect(found[0]).toBe('proteger');
    expect(found).toContain('deverrouiller');
  });
  it('« word » trouve les outils Word dans les deux sens', () => {
    const found = ids('word');
    expect(found).toContain('pdf-word');
    expect(found).toContain('word-pdf');
  });
  it('cherche par format de fichier', () => {
    expect(ids('docx')).toContain('word-pdf');
    expect(ids('.heic')).toContain('heic-jpg');
    expect(ids('xlsx')).toContain('excel-pdf');
    expect(ids('webp')).toContain('image-convertir');
  });
  it('tolère une faute de frappe', () => {
    expect(ids('compreser')).toContain('compresser');
    expect(ids('fusionnr')).toContain('fusionner');
  });
  it('exige tous les mots de la requête', () => {
    const found = ids('compresser image');
    expect(found[0]).toBe('image-compresser');
    expect(found).not.toContain('fusionner');
  });
  it('ne renvoie rien pour une requête sans rapport', () => {
    expect(ids('zzzzqqq')).toEqual([]);
  });
  it('indexe la vraie liste d’outils sans en perdre', () => {
    const real = buildSearchIndex(
      realTools,
      Object.fromEntries(Object.entries(realConfigs).map(([id, config]) => [id, config.accept])),
    );
    expect(searchTools(real, '')).toHaveLength(realTools.length);
    expect(searchTools(real, 'pdf').length).toBeGreaterThan(0);
    for (const tool of realTools) {
      expect(searchTools(real, tool.name).map((found) => found.id), tool.name).toContain(tool.id);
    }
  });
});
