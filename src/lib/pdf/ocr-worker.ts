import { isNativeApp } from '../native';

/** Moteur de reconnaissance, français et anglais, entièrement local. À arrêter avec `terminate()`. */
export async function creerMoteurOcr(suivre?: (etape: { status: string; progress: number }) => void) {
  const Tesseract = await import('tesseract.js');
  // Données ou moteur introuvables : la bibliothèque prévient par `errorHandler`,
  // mais sa promesse peut rester en attente sans fin.
  let echouer: (raison: Error) => void = () => undefined;
  const echec = new Promise<never>((_, reject) => { echouer = reject; });
  echec.catch(() => undefined);
  const demarrage = Tesseract.createWorker('fra+eng', 1, {
    workerPath: '/tess/worker.min.js',
    corePath: '/tess',
    langPath: '/tessdata',
    // L'APK Android décompresse les .gz à la construction : les données y
    // sont servies sous « fra.traineddata ».
    gzip: !isNativeApp(),
    // Worker lancé depuis son fichier, pas depuis un blob : les extensions de
    // navigateur refusent qu'un worker « blob » charge leurs fichiers.
    workerBlobURL: false,
    ...(suivre ? { logger: suivre } : {}),
    errorHandler: (raison: unknown) => echouer(new Error(`La lecture de texte n'a pas pu démarrer (${raison instanceof Error ? raison.message : String(raison)}).`)),
  });
  return Promise.race([demarrage, echec]);
}
