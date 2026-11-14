import { beforeEach, describe, expect, it } from 'vitest';
import type { ToolOption } from '@/lib/pdf/types';
import { toolConfigs } from '@/lib/pdf/tool-config';
import {
  clearSavedOptions, defaultOptionValues, initialOptionValues, isOptionVisible, loadSavedOptions, pickPersistableOptions,
  sanitizeSavedOptions, saveOptions,
} from './option-persistence';
import { fixtureConfigs, installMemoryStorage } from './test-fixtures';

const definitions: ToolOption[] = [
  { type: 'select', key: 'level', label: 'Niveau', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], defaultValue: 'a' },
  { type: 'number', key: 'opacity', label: 'Opacité', min: 5, max: 80, defaultValue: 30 },
  { type: 'text', key: 'name', label: 'Nom du signataire' },
  { type: 'password', key: 'password', label: 'Mot de passe' },
  { type: 'signature', key: 'signature', label: 'Signature' },
];

beforeEach(() => { installMemoryStorage(); });

describe('pickPersistableOptions', () => {
  it('ne garde que les listes de choix et les nombres', () => {
    const kept = pickPersistableOptions(definitions, {
      level: 'b', opacity: 55, name: 'Jeanne Martin', password: 'secret', signature: 'data:image/png;base64,AAAA',
    });
    expect(kept).toEqual({ level: 'b', opacity: 55 });
  });
  it('ignore les valeurs vides et les clés inconnues', () => {
    expect(pickPersistableOptions(definitions, { level: '', autre: 'x' })).toEqual({});
  });
});

describe('sanitizeSavedOptions', () => {
  it('rejette un choix disparu, un nombre hors bornes et tout type sensible', () => {
    expect(
      sanitizeSavedOptions(definitions, { level: 'zzz', opacity: 999, name: 'x', password: 'secret', signature: 'data:' }),
    ).toEqual({});
    expect(sanitizeSavedOptions(definitions, { level: 'b', opacity: 40 })).toEqual({ level: 'b', opacity: 40 });
  });
  it('résiste aux contenus inattendus', () => {
    expect(sanitizeSavedOptions(definitions, null)).toEqual({});
    expect(sanitizeSavedOptions(definitions, 'texte')).toEqual({});
    expect(sanitizeSavedOptions(definitions, [1, 2])).toEqual({});
    expect(sanitizeSavedOptions(definitions, { opacity: '40' })).toEqual({});
  });
});

describe('stockage', () => {
  it('n’écrit jamais mot de passe, signature ni texte saisi', () => {
    saveOptions('demo', definitions, {
      level: 'b', opacity: 55, name: 'Jeanne Martin', password: 'tres-secret', signature: 'data:image/png;base64,AAAA',
    });
    const raw = window.localStorage.getItem('docusur:options:demo') ?? '';
    expect(JSON.parse(raw)).toEqual({ level: 'b', opacity: 55 });
    expect(raw).not.toContain('tres-secret');
    expect(raw).not.toContain('Jeanne');
    expect(raw).not.toContain('data:image');
  });
  it('relit, fusionne avec les défauts, puis efface', () => {
    saveOptions('demo', definitions, { level: 'b' });
    expect(loadSavedOptions('demo', definitions)).toEqual({ level: 'b' });
    expect(initialOptionValues('demo', definitions)).toEqual({ level: 'b', opacity: 30 });
    clearSavedOptions('demo');
    expect(initialOptionValues('demo', definitions)).toEqual(defaultOptionValues(definitions));
  });
  it('n’écrit rien pour un outil sans réglage mémorisable', () => {
    saveOptions('proteger', fixtureConfigs.proteger.options, { password: 'secret' });
    expect(window.localStorage.length).toBe(0);
  });
  it('ignore un contenu corrompu', () => {
    window.localStorage.setItem('docusur:options:demo', '{pas du json');
    expect(loadSavedOptions('demo', definitions)).toEqual({});
  });
});

describe('nouveaux types d’options', () => {
  const extra: ToolOption[] = [
    { type: 'checkbox', key: 'keep', label: 'Conserver', defaultValue: 'non' },
    { type: 'color', key: 'ink', label: 'Couleur', defaultValue: '#000000' },
    { type: 'range', key: 'angle', label: 'Angle', min: 0, max: 90, defaultValue: 45 },
    { type: 'text', key: 'custom', label: 'Texte libre', showIf: { key: 'keep', equals: ['oui'] }, required: true },
  ];
  it('mémorise cases, couleurs et curseurs valides, rejette le reste', () => {
    expect(sanitizeSavedOptions(extra, { keep: 'oui', ink: '#A1b2C3', angle: 30 })).toEqual({ keep: 'oui', ink: '#A1b2C3', angle: 30 });
    expect(sanitizeSavedOptions(extra, { keep: 'peut-être', ink: 'rouge', angle: 120, custom: 'x' })).toEqual({});
  });
  it('sait si une option conditionnelle est affichée', () => {
    expect(isOptionVisible(extra[3], extra, {})).toBe(false);
    expect(isOptionVisible(extra[3], extra, { keep: 'oui' })).toBe(true);
    expect(isOptionVisible(extra[0], extra, {})).toBe(true);
  });
});

describe('configuration réelle', () => {
  it('aucun outil ne peut faire enregistrer un mot de passe ou une signature', () => {
    for (const [id, config] of Object.entries(toolConfigs)) {
      const values = Object.fromEntries((config.options ?? []).map((option) => [option.key, 'SENSIBLE']));
      const kept = pickPersistableOptions(config.options, values);
      for (const option of config.options ?? []) {
        if (option.type === 'password' || option.type === 'signature' || option.type === 'text') {
          expect(kept, `${id}.${option.key}`).not.toHaveProperty(option.key);
        }
      }
    }
  });
});
