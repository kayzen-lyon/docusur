import { describe, expect, it } from 'vitest';
import { toolConfigs as realConfigs } from '@/lib/pdf/tool-config';
import { fixtureConfigs as toolConfigs } from './test-fixtures';
import { buildFaq, buildHowItWorks, describeFileCount, getDisabledReason, isOptionFilled, limitsSentence } from './tool-help';

const pdf = (name: string, size = 1000) => ({ name, size });
const MO = 1024 * 1024;

describe('getDisabledReason', () => {
  it('demande un fichier', () => {
    expect(getDisabledReason(toolConfigs.diviser, [], {})).toBe('Ajoutez un fichier.');
  });
  it('demande le nombre minimal de fichiers', () => {
    expect(getDisabledReason(toolConfigs.fusionner, [], {})).toBe('Ajoutez au moins 2 fichiers.');
    expect(getDisabledReason(toolConfigs.fusionner, [pdf('a.pdf')], {})).toBe("Ajoutez au moins 2 fichiers (1 pour l'instant).");
    expect(getDisabledReason(toolConfigs.fusionner, [pdf('a.pdf'), pdf('b.pdf')], {})).toBeNull();
  });
  it('demande le mot de passe', () => {
    expect(getDisabledReason(toolConfigs.proteger, [pdf('a.pdf')], {})).toBe('Renseignez le mot de passe.');
    expect(getDisabledReason(toolConfigs.proteger, [pdf('a.pdf')], { password: '   ' })).toBe('Renseignez le mot de passe.');
    expect(getDisabledReason(toolConfigs.proteger, [pdf('a.pdf')], { password: 'x' })).toBeNull();
  });
  it('demande la signature, puis nomme un champ texte manquant', () => {
    expect(getDisabledReason(toolConfigs['signature-manuscrite'], [pdf('a.pdf')], {})).toBe('Ajoutez votre signature.');
    expect(getDisabledReason(toolConfigs.filigrane, [pdf('a.pdf')], { opacity: 30 })).toBe('Renseignez le champ « Texte du filigrane ».');
  });
  it('ne réclame pas de fichier à un générateur', () => {
    expect(getDisabledReason(toolConfigs['qr-code'], [], {})).toBe('Renseignez le champ « Texte ou URL du QR code ».');
    expect(getDisabledReason(toolConfigs['qr-code'], [], { text: 'https://exemple.fr' })).toBeNull();
  });
  it('signale un fichier trop lourd avant le lancement', () => {
    const reason = getDisabledReason(toolConfigs.compresser, [pdf('gros.pdf', 301 * MO)], { level: 'sans-perte' });
    expect(reason).toContain('gros.pdf');
    expect(reason).toContain('par fichier');
  });
  it('ignore un champ obligatoire masqué par une autre option', () => {
    const config = {
      accept: '.pdf', multiple: false, available: true,
      options: [
        { type: 'select' as const, key: 'preset', label: 'Tampon', choices: [{ value: 'a', label: 'A' }, { value: 'custom', label: 'Autre' }], defaultValue: 'a' },
        { type: 'text' as const, key: 'text', label: 'Texte personnalisé', required: true, showIf: { key: 'preset', equals: ['custom'] } },
      ],
    };
    expect(getDisabledReason(config, [pdf('a.pdf')], { preset: 'a' })).toBeNull();
    expect(getDisabledReason(config, [pdf('a.pdf')], { preset: 'custom' })).toBe('Renseignez le champ « Texte personnalisé ».');
  });
  it('accepte zéro comme valeur numérique renseignée', () => {
    expect(isOptionFilled(0)).toBe(true);
    expect(isOptionFilled('')).toBe(false);
    expect(isOptionFilled(undefined)).toBe(false);
  });
});

describe('textes d’aide', () => {
  it('décrit le nombre de fichiers', () => {
    expect(describeFileCount(toolConfigs.diviser)).toBe('1 fichier');
    expect(describeFileCount(toolConfigs.fusionner)).toBe('de 2 à 20 fichiers');
    expect(describeFileCount(toolConfigs.comparer)).toBe('2 fichiers');
    expect(describeFileCount(toolConfigs['jpg-pdf'])).toBe("jusqu'à 50 fichiers");
  });
  it('cite les plafonds réels', () => {
    expect(limitsSentence()).toBe('300 Mo par fichier et 600 Mo au total');
  });
  it('décrit les étapes d’un outil à fichiers multiples', () => {
    const steps = buildHowItWorks(toolConfigs.fusionner);
    expect(steps[0]).toContain('de 2 à 20 fichiers');
    expect(steps[0]).toContain('PDF');
    expect(steps.at(-2)).toContain('dans votre navigateur');
  });
  it('décrit un générateur sans parler de fichier à ajouter', () => {
    const steps = buildHowItWorks(toolConfigs['qr-code']);
    expect(steps[0]).toBe('Renseignez : Texte ou URL du QR code.');
    expect(steps.join(' ')).not.toContain('Ajoutez');
  });
  it('construit une FAQ fidèle à la configuration', () => {
    const faq = buildFaq(toolConfigs.compresser);
    const answers = faq.map((entry) => entry.answer).join(' ');
    expect(faq.length).toBeGreaterThanOrEqual(4);
    expect(answers).toContain('PDF');
    expect(answers).toContain('un fichier à la fois');
    expect(answers).toContain('300 Mo par fichier et 600 Mo au total');
    expect(answers).toContain('pas téléversé');
    expect(faq.some((entry) => entry.question.includes('mémorisés'))).toBe(true);
  });
  it('n’évoque pas la mémorisation quand rien n’est mémorisable', () => {
    expect(buildFaq(toolConfigs.proteger).some((entry) => entry.question.includes('mémorisés'))).toBe(false);
    expect(buildFaq(toolConfigs['qr-code']).some((entry) => entry.question.includes('formats'))).toBe(false);
  });
  it('produit une aide pour chaque outil réellement configuré', () => {
    for (const config of Object.values(realConfigs)) {
      expect(buildHowItWorks(config).length).toBeGreaterThanOrEqual(2);
      expect(buildFaq(config).length).toBeGreaterThanOrEqual(1);
    }
  });
});
