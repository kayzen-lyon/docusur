import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProcessorFn } from '@/lib/pdf/types';
import { avecMoteurNatif, estNatif, IDS_NATIFS } from './registre';

const pdf = (nom = 'a.pdf', contenu = '%PDF-1.7 contenu') => new File([contenu], nom, { type: 'application/pdf' });
const INFOS = { pages: 0, traitees: [], blanches: 0, reduites: 0, occurrences: 0, incomplet: false, textes: [], lisibles: 0 };

interface Fin { infos?: Partial<typeof INFOS>; sorties?: string[]; tronque?: boolean; erreur?: { code: string; message: string; fichier?: number } }

/** Moteur simulé : une fin par action. */
function simuler(fins: Record<string, Fin>) {
  const demandes: Record<string, unknown>[] = [];
  const appels: string[] = [];
  let numero = 0;
  const travaux = new Map<number, Fin>();
  vi.stubGlobal('fetch', vi.fn(async (adresse: string, init?: RequestInit) => {
    const url = new URL(adresse, 'http://docusur.localhost');
    const action = url.pathname.replace('/__moteur/', '');
    const n = url.searchParams.get('n');
    appels.push(action);
    const json = (valeur: unknown) => new Response(JSON.stringify(valeur));
    if (action === 'deposer') return json(++numero);
    if (action === 'lancer') {
      const demande = JSON.parse(String(init?.body)) as { action: string };
      demandes.push(demande);
      travaux.set(++numero, fins[demande.action] ?? { erreur: { code: 'interne', message: 'imprévu' } });
      return json(numero);
    }
    const fin = travaux.get(Number(n));
    if (action === 'suivre') {
      return json({
        fait: 1, total: 2, fini: true, erreur: fin?.erreur ?? null, infos: { ...INFOS, ...fin?.infos },
        sorties: (fin?.sorties ?? []).map((s) => [s.length, 0]),
      });
    }
    if (action === 'resultat') return new Response(fin?.tronque ? '' : fin?.sorties?.[Number(url.searchParams.get('i'))]);
    return json(null);
  }));
  return { demandes, appels };
}

/** Mode image : la compression sans perte reste au site. */
const IMAGE = { level: 'recommande' };
const duSite = vi.fn<ProcessorFn>(async () => ({ files: [], message: 'site' }));
const registre = () => avecMoteurNatif(Object.fromEntries([...IDS_NATIFS, 'pivoter'].map((id) => [id, duSite])));

beforeEach(() => { vi.stubGlobal('__DOCUSUR_BUREAU__', true); duSite.mockClear(); });
afterEach(() => vi.unstubAllGlobals());

describe('choix du moteur', () => {
  it("ne change rien hors de l'application Windows", () => {
    vi.stubGlobal('__DOCUSUR_BUREAU__', undefined);
    const site = { compresser: duSite };
    expect(avecMoteurNatif(site)).toBe(site);
    expect(estNatif('compresser')).toBe(false);
  });

  it('garde la version du site pour les autres outils', () => {
    expect(registre().pivoter).toBe(duSite);
    expect(registre().compresser).not.toBe(duSite);
  });

  it('reprend avec la version du site si le moteur tombe en panne', async () => {
    simuler({ compresser: { erreur: { code: 'interne', message: 'arrêt' } } });
    const alerte = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect((await registre().compresser([pdf()], () => undefined, IMAGE)).message).toBe('site');
    alerte.mockRestore();
  });

  it('transmet un refus sans relancer le traitement', async () => {
    const { appels } = simuler({ compresser: { erreur: { code: 'protege', message: '' } } });
    await expect(registre().compresser([pdf('secret.pdf')], () => undefined, IMAGE)).rejects.toThrow(/« secret\.pdf »/);
    expect(duSite).not.toHaveBeenCalled();
    // Le document confié est effacé, même après un refus.
    expect(appels.filter((a) => a === 'oublier')).toHaveLength(1);
  });

  it('la compression sans perte reste traitée par la version du site', async () => {
    const { appels } = simuler({});
    expect((await registre().compresser([pdf()], () => undefined, {})).message).toBe('site');
    expect(appels).toEqual([]);
  });

  it('une image à reconnaître reste traitée par la version du site', async () => {
    simuler({});
    const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    expect((await registre().ocr([photo], () => undefined, {})).message).toBe('site');
  });
});

describe('outils natifs', () => {
  it('diviser : découpe les octets reçus et nomme les fichiers', async () => {
    const { demandes } = simuler({ compter: { infos: { pages: 5 } }, decouper: { sorties: ['un', 'deux!', 'trois'] } });
    const { files, message } = await registre().diviser([pdf('doc.pdf')], () => undefined, { mode: 'ranges', ranges: '1, 2-3, 5' });
    expect(demandes[1]).toMatchObject({ action: 'decouper', groupes: [[0], [1, 2], [4]] });
    expect(await Promise.all(files.map((f) => f.blob.text()))).toEqual(['un', 'deux!', 'trois']);
    expect(files.map((f) => f.filename.replace(/^.*?(page|partie)/, '$1'))).toEqual(['page_1.pdf', 'pages_2-3.pdf', 'page_5.pdf']);
    expect(message).toBe('3 fichier(s) créé(s) à partir de 5 page(s).');
  });

  it("compresser : rend le fichier d'origine quand il n'y a rien à gagner", async () => {
    simuler({ compresser: { sorties: ['x'.repeat(500)] } });
    const original = pdf();
    const { files, message } = await registre().compresser([original], () => undefined, IMAGE);
    expect(files[0].blob).toBe(original);
    expect(message).toMatch(/déjà optimisé/);
  });

  it('censurer : dit que rien n’a été trouvé', async () => {
    simuler({ censurer: { erreur: { code: 'aucune-occurrence', message: '' } } });
    await expect(registre().censurer([pdf()], () => undefined, { searchText: 'absent' })).rejects.toThrow(/rien n'a été censuré/);
    await expect(registre().censurer([pdf()], () => undefined, { searchText: ' , ' })).rejects.toThrow(/saisir le texte/);
  });

  it('annuler arrête le traitement en cours', async () => {
    const { appels } = simuler({ compresser: { sorties: ['x'] } });
    const arret = new AbortController();
    const resultat = registre().compresser([pdf()], () => arret.abort(), IMAGE, arret.signal);
    await expect(resultat).rejects.toThrow();
    expect(duSite).not.toHaveBeenCalled();
    expect(appels).not.toContain('resultat');
  });

  it("annuler pendant le lancement arrête aussi le moteur", async () => {
    const { appels } = simuler({ compresser: { sorties: ['x'] } });
    const arret = new AbortController();
    const simule = globalThis.fetch;
    vi.stubGlobal('fetch', async (adresse: string, init?: RequestInit) => {
      const reponse = await simule(adresse, init);
      if (adresse.endsWith('lancer')) arret.abort();
      return reponse;
    });
    await expect(registre().compresser([pdf()], () => undefined, IMAGE, arret.signal)).rejects.toThrow();
    expect(appels).toContain('annuler');
  });

  it('un résultat tronqué n’est jamais présenté comme réussi', async () => {
    simuler({ compresser: { sorties: ['x'], tronque: true } });
    const alerte = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect((await registre().compresser([pdf()], () => undefined, IMAGE)).message).toBe('site');
    alerte.mockRestore();
  });
});
