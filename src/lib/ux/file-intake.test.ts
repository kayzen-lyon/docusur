import { describe, expect, it } from 'vitest';
import { tools as realTools } from '@/constants/tools';
import { toolConfigs as realConfigs } from '@/lib/pdf/tool-config';
import { fixtureConfigs as toolConfigs, fixtureTools as tools } from './test-fixtures';
import {
  acceptedExtensions, compatibleTools, fileKey, formatAcceptList, intakeFiles, isAcceptedName, maxFilesOf, moveItem, toolsForFiles,
} from './file-intake';

const f = (name: string) => ({ name });

describe('extensions', () => {
  it('normalise la liste acceptée', () => {
    expect(acceptedExtensions('.pdf, .PNG,jpg')).toEqual(['.pdf', '.png']);
    expect(acceptedExtensions('')).toEqual([]);
  });
  it('compare sans tenir compte de la casse', () => {
    expect(isAcceptedName('Rapport.PDF', ['.pdf'])).toBe(true);
    expect(isAcceptedName('photo.jpg', ['.pdf'])).toBe(false);
    expect(isAcceptedName('n-importe.quoi', [])).toBe(true);
  });
  it('formate pour l’affichage', () => {
    expect(formatAcceptList('.pdf,.jpg')).toBe('PDF, JPG');
    expect(formatAcceptList('')).toBe('tous les types de fichiers');
  });
});

describe('intakeFiles', () => {
  const merge = { accept: '.pdf', multiple: true, maxFiles: 3 };
  const single = { accept: '.pdf', multiple: false };

  it('ajoute à la suite et signale les refus', () => {
    const result = intakeFiles(merge, [f('a.pdf')], [f('b.pdf'), f('c.png')]);
    expect(result.files.map((x) => x.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(result.added.map((x) => x.name)).toEqual(['b.pdf']);
    expect(result.rejected).toEqual(['c.png']);
    expect(result.overflow).toBe(0);
  });
  it('respecte le plafond et compte le surplus', () => {
    const result = intakeFiles(merge, [f('a.pdf'), f('b.pdf')], [f('c.pdf'), f('d.pdf'), f('e.pdf')]);
    expect(result.files).toHaveLength(3);
    expect(result.overflow).toBe(2);
  });
  it('remplace le fichier pour un outil à fichier unique', () => {
    const result = intakeFiles(single, [f('ancien.pdf')], [f('nouveau.pdf'), f('autre.pdf')]);
    expect(result.files.map((x) => x.name)).toEqual(['nouveau.pdf']);
    expect(result.replaced).toBe(true);
    expect(result.overflow).toBe(1);
  });
  it('laisse la liste intacte si rien n’est accepté', () => {
    const current = [f('a.pdf')];
    const result = intakeFiles(single, current, [f('x.txt')]);
    expect(result.files).toEqual(current);
    expect(result.added).toEqual([]);
    expect(result.rejected).toEqual(['x.txt']);
  });
  it('applique 50 fichiers par défaut aux outils multiples', () => {
    expect(maxFilesOf({ accept: '', multiple: true })).toBe(50);
    expect(maxFilesOf({ accept: '', multiple: false, maxFiles: 9 })).toBe(1);
  });
});

describe('moveItem', () => {
  it('déplace sans modifier la liste d’origine', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
  it('ignore les index hors bornes', () => {
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], -1, 0)).toEqual(['a', 'b']);
  });
});

describe('compatibleTools', () => {
  const idsFor = (names: string[], current?: string) =>
    compatibleTools(names.map(f), tools, toolConfigs, current).map((tool) => tool.id);

  it('propose les outils PDF pour un PDF, sans l’outil courant', () => {
    const found = idsFor(['resultat.pdf'], 'compresser');
    expect(found).not.toContain('compresser');
    expect(found.slice(0, 2)).toEqual(['proteger', 'fusionner']);
    expect(found).not.toContain('word-pdf');
  });
  it('écarte les générateurs, les flux personnalisés et l’outil « tout type »', () => {
    const found = idsFor(['a.pdf']);
    expect(found).not.toContain('qr-code');
    expect(found).not.toContain('editeur-pdf');
    expect(found).not.toContain('empreinte');
  });
  it('ne propose que des outils multi-fichiers pour plusieurs résultats', () => {
    const found = idsFor(['p1.jpg', 'p2.jpg', 'p3.jpg']);
    expect(found).toContain('jpg-pdf');
    expect(found).not.toContain('image-compresser');
  });
  it('tient compte du nombre maximal de fichiers', () => {
    expect(idsFor(['a.pdf', 'b.pdf', 'c.pdf'])).not.toContain('comparer');
  });
  it('ne propose, sur les vrais outils, que des outils qui acceptent le fichier', () => {
    const found = compatibleTools([f('resultat.pdf')], realTools, realConfigs, 'compresser');
    expect(found.length).toBeGreaterThan(0);
    for (const tool of found) {
      const config = realConfigs[tool.id];
      expect(tool.id).not.toBe('compresser');
      expect(config.noInput, tool.id).toBeFalsy();
      expect(acceptedExtensions(config.accept), tool.id).toContain('.pdf');
    }
  });
  it('renvoie une liste vide sans fichier ou pour un type inconnu', () => {
    expect(idsFor([])).toEqual([]);
    expect(idsFor(['archive.zip'])).toEqual([]);
  });
});

describe('toolsForFiles', () => {
  const idsFor = (...names: string[]) => toolsForFiles(names.map(f), realTools, realConfigs).map((tool) => tool.id);

  it('propose d’abord les gestes courants, éditeurs compris, pour un PDF', () => {
    const found = idsFor('contrat.pdf');
    expect(found.slice(0, 3)).toEqual(['editeur-pdf', 'compresser', 'pdf-word']);
    expect(found).toEqual(expect.arrayContaining(['signets', 'remplir-formulaire', 'censurer-zones']));
  });
  it('écarte les outils qui ne savent pas reprendre un fichier', () => {
    expect(idsFor('photo.jpg')).not.toContain('scanner-camera');
    expect(idsFor('contrat.pdf')).not.toContain('empreinte');
  });
  it('ne garde que les outils multi-fichiers pour plusieurs PDF', () => {
    const found = idsFor('a.pdf', 'b.pdf', 'c.pdf');
    expect(found).toContain('fusionner');
    expect(found).not.toContain('compresser');
  });
  it('renvoie une liste vide sans fichier ou pour un type inconnu', () => {
    expect(idsFor()).toEqual([]);
    expect(idsFor('archive.zip')).toEqual([]);
  });
});

describe('fileKey', () => {
  it('donne une clé stable par objet, distincte pour deux fichiers jumeaux', () => {
    const a = { name: 'x.pdf' };
    const b = { name: 'x.pdf' };
    expect(fileKey(a)).toBe(fileKey(a));
    expect(fileKey(a)).not.toBe(fileKey(b));
  });
});
