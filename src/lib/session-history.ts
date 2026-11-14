// Historique de session de DocuSûr, dans IndexedDB : il ne contient que le
// nom et la taille des fichiers traités, jamais leur contenu, et n'est pas
// transmis. Chaque entrée est effacée une heure après sa création :
//  - à chaque lecture de l'historique (dans la même transaction) ;
//  - quand l'onglet passe en arrière-plan ou se ferme, et toutes les cinq
//    minutes tant qu'il est ouvert (installHistoryAutoPurge) ;
//  - au démarrage de l'application (purgeExpired, appelé par main.tsx).

const DB_NAME = 'docusur-history';
const STORE_NAME = 'sessions';
const DB_VERSION = 1;
export const MAX_AGE_MS = 60 * 60 * 1000; // 1 heure
const PURGE_INTERVAL_MS = 5 * 60 * 1000;

export interface HistoryEntry {
  id: string;
  fileName: string;
  toolId: string;
  toolName: string;
  timestamp: number;
  fileSize: number;
}

/** Sépare les entrées encore valables de celles qui ont dépassé une heure. */
export function partitionByAge<T extends { timestamp: number }>(
  entries: readonly T[],
  now: number = Date.now(),
): { fresh: T[]; expired: T[] } {
  const cutoff = now - MAX_AGE_MS;
  const fresh: T[] = [];
  const expired: T[] = [];
  for (const entry of entries) (entry.timestamp >= cutoff ? fresh : expired).push(entry);
  return { fresh, expired };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB bloquée'));
  });
}

/** Attend la fin réelle de la transaction, puis referme la connexion. */
function settle(db: IDBDatabase, tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Transaction annulée')); };
  });
}

function getAll(store: IDBObjectStore): Promise<HistoryEntry[]> {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as HistoryEntry[]);
    request.onerror = () => reject(request.error);
  });
}

function newId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function addHistoryEntry(entry: Omit<HistoryEntry, 'id' | 'timestamp'>): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const done = settle(db, tx);
  tx.objectStore(STORE_NAME).add({ ...entry, id: newId(), timestamp: Date.now() });
  return done;
}

/** Lit les entrées de moins d'une heure et supprime les autres dans la même transaction. */
export async function getRecentHistory(): Promise<HistoryEntry[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const done = settle(db, tx);
  const store = tx.objectStore(STORE_NAME);
  const { fresh, expired } = partitionByAge(await getAll(store));
  expired.forEach((entry) => store.delete(entry.id));
  await done;
  return fresh.sort((a, b) => b.timestamp - a.timestamp);
}

export async function clearHistory(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const done = settle(db, tx);
  tx.objectStore(STORE_NAME).clear();
  return done;
}

/** Supprime les entrées de plus d'une heure ; la promesse se résout une fois l'écriture terminée. */
export async function purgeExpired(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const done = settle(db, tx);
  const store = tx.objectStore(STORE_NAME);
  const { expired } = partitionByAge(await getAll(store));
  expired.forEach((entry) => store.delete(entry.id));
  return done;
}

let autoPurgeUsers = 0;
let autoPurgeTimer: number | undefined;

function purgeQuietly() {
  purgeExpired().catch(() => undefined);
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') purgeQuietly();
}

/**
 * Purge sans attendre le prochain démarrage : quand l'onglet est masqué ou
 * fermé, et à intervalle régulier tant qu'il reste ouvert. Renvoie la
 * fonction de désinstallation.
 *
 * Limite connue : un navigateur fermé ne peut exécuter aucun code. Une
 * entrée créée juste avant la fermeture n'est donc effacée qu'à la visite
 * suivante — elle n'est en revanche plus jamais affichée passé une heure.
 */
export function installHistoryAutoPurge(): () => void {
  autoPurgeUsers += 1;
  if (autoPurgeUsers === 1) {
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', purgeQuietly);
    autoPurgeTimer = window.setInterval(purgeQuietly, PURGE_INTERVAL_MS);
  }
  let installed = true;
  return () => {
    if (!installed) return;
    installed = false;
    autoPurgeUsers -= 1;
    if (autoPurgeUsers === 0) {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', purgeQuietly);
      window.clearInterval(autoPurgeTimer);
      autoPurgeTimer = undefined;
    }
  };
}
