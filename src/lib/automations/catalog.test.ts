import { describe, expect, it } from 'vitest';
import { tools } from '@/constants/tools';
import { toolConfigs } from '@/lib/pdf/tool-config';
import type { ToolOption } from '@/lib/pdf/types';
import { PRODUCES, isAutomatable, isSensitiveOption, outputExtension, startingExtensions, toolsAccepting } from './catalog';

const option = (toolId: string, key: string): ToolOption => {
  const found = toolConfigs[toolId].options?.find((o) => o.key === key);
  if (!found) throw new Error(`Option ${toolId}.${key} introuvable`);
  return found;
};

/** Outils automatisables dont la sortie n'est pas un fichier réutilisable par une étape suivante. */
const WITHOUT_PRODUCES = [
  // Rapports (texte ou JSON à lire, pas à retraiter)
  'empreinte', 'infos-pdf', 'analyse-structure', 'comparer', 'extraire-liens', 'lire-qr', 'detecter-langue',
  'verifier-signature', 'accessibilite',
  // Archives ZIP
  'extraire-images', 'pieces-jointes', 'diviser-taille',
  // Sorties multiples ou format dépendant du contenu du fichier
  'ocr', // un PDF cherchable ET un .txt
  'image-compresser', // JPG, ou le fichier d'origine rendu tel quel
  'image-pivoter', // format suivant le contenu réel de l'image
];

describe('isSensitiveOption', () => {
  it('reconnaît les champs mot de passe, signature et marqués sensibles', () => {
    expect(isSensitiveOption({ type: 'password', key: 'a', label: 'A' })).toBe(true);
    expect(isSensitiveOption({ type: 'signature', key: 'a', label: 'A' })).toBe(true);
    expect(isSensitiveOption({ type: 'text', key: 'a', label: 'A', sensitive: true })).toBe(true);
    expect(isSensitiveOption({ type: 'text', key: 'a', label: 'A' })).toBe(false);
  });

  it('marque les saisies pouvant contenir une donnée personnelle', () => {
    expect(isSensitiveOption(option('censurer', 'searchText'))).toBe(true);
    expect(isSensitiveOption(option('signer', 'name'))).toBe(true);
    expect(isSensitiveOption(option('qr-code', 'text'))).toBe(true);
    expect(isSensitiveOption(option('empreinte', 'expected'))).toBe(true);
    expect(isSensitiveOption(option('modifier', 'text'))).toBe(true);
    expect(isSensitiveOption(option('bates', 'prefix'))).toBe(true);
    for (const key of ['title', 'author', 'subject', 'keywords']) {
      expect(isSensitiveOption(option('metadonnees', key))).toBe(true);
    }
    expect(isSensitiveOption(option('proteger', 'password'))).toBe(true);
    expect(isSensitiveOption(option('proteger', 'ownerPassword'))).toBe(true);
  });

  it('laisse les textes non secrets dans la recette', () => {
    expect(isSensitiveOption(option('filigrane', 'text'))).toBe(false);
    expect(isSensitiveOption(option('entete-pied', 'header'))).toBe(false);
    expect(isSensitiveOption(option('entete-pied', 'footer'))).toBe(false);
    expect(isSensitiveOption(option('extraire-pages', 'pages'))).toBe(false);
    expect(isSensitiveOption(option('tampon', 'text'))).toBe(false);
  });
});

describe('isAutomatable', () => {
  it('exclut les outils sans entrée, interactifs, à signature ou à deux types de fichiers', () => {
    for (const id of ['editeur-pdf', 'scanner-camera', 'signature-manuscrite', 'filigrane-image', 'qr-code', 'pdf-test']) {
      expect(isAutomatable(id), id).toBe(false);
    }
  });

  it('accepte les autres outils et refuse un identifiant inconnu', () => {
    for (const id of ['compresser', 'fusionner', 'proteger']) expect(isAutomatable(id), id).toBe(true);
    expect(isAutomatable('inconnu')).toBe(false);
  });
});

describe('produces', () => {
  const automatable = tools.filter((t) => isAutomatable(t.id));

  it('est déclaré par chaque outil automatisable, sauf les exceptions listées', () => {
    const missing = automatable.filter((t) => !PRODUCES[t.id]).map((t) => t.id).sort();
    expect(missing).toEqual([...WITHOUT_PRODUCES].sort());
  });

  it('donne toujours une extension avec le point, en minuscules', () => {
    for (const { id } of automatable) {
      const config = toolConfigs[id];
      if (!PRODUCES[id]) continue;
      const defaults = Object.fromEntries((config.options ?? []).map((o) => [o.key, o.defaultValue ?? '']));
      const extension = outputExtension(id, defaults);
      expect(extension, id).toMatch(/^\.[a-z0-9]+$/);
    }
  });

  it('suit les réglages quand le format en dépend', () => {
    expect(outputExtension('pdf-jpg', { format: 'png' })).toBe('.png');
    expect(outputExtension('pdf-jpg', { format: 'jpg' })).toBe('.jpg');
    expect(outputExtension('image-convertir', { format: 'webp' })).toBe('.webp');
    expect(outputExtension('image-convertir', { format: 'png' })).toBe('.png');
    expect(outputExtension('compresser', {})).toBe('.pdf');
    expect(outputExtension('pdf-word', {})).toBe('.docx');
  });

  it('vaut null sans déclaration ou pour un outil inconnu', () => {
    expect(outputExtension('empreinte', {})).toBeNull();
    expect(outputExtension('inconnu', {})).toBeNull();
  });
});

describe('startingExtensions / toolsAccepting', () => {
  it('liste les extensions acceptées, .pdf en premier puis par ordre alphabétique', () => {
    const extensions = startingExtensions();
    expect(extensions[0]).toBe('.pdf');
    expect(extensions.slice(1)).toEqual([...extensions.slice(1)].sort());
    expect(extensions).toContain('.docx');
    expect(new Set(extensions).size).toBe(extensions.length);
  });

  it('trouve les outils d\'une extension, dans l\'ordre du catalogue', () => {
    const ids = toolsAccepting('.pdf').map((t) => t.id);
    expect(ids).toContain('compresser');
    expect(ids).not.toContain('jpg-pdf');
    expect(ids).not.toContain('editeur-pdf');
    expect(ids.indexOf('fusionner')).toBeLessThan(ids.indexOf('compresser'));
    expect(toolsAccepting('.jpg').map((t) => t.id)).toContain('jpg-pdf');
  });
});
