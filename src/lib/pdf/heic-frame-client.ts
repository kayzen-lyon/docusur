// Conversion HEIC → JPEG dans un cadre caché de même origine (/heic-frame).
//
// heic2any construit du code à l'exécution (`new Function`, dans son worker) :
// il exige `unsafe-eval`, que la page principale n'accorde pas. Le cadre a sa
// propre politique de sécurité (vercel.json, public/_headers), sans accès réseau
// sortant ; il ne reçoit que le fichier, par postMessage, et ne renvoie que les
// images converties. Rien ne quitte le navigateur.

const FRAME_PATH = '/heic-frame';
const LOAD_TIMEOUT_MS = 20_000;

interface ResultMessage {
  type: 'docusur-heic-result';
  id: number;
  ok: boolean;
  buffers?: ArrayBuffer[];
  error?: string;
}

let frameReady: Promise<HTMLIFrameElement> | null = null;
const pending = new Map<number, (message: ResultMessage) => void>();
let sequence = 0;

function loadFrame(): Promise<HTMLIFrameElement> {
  if (frameReady) return frameReady;
  frameReady = new Promise<HTMLIFrameElement>((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.src = FRAME_PATH;
    frame.hidden = true;
    frame.title = 'Conversion HEIC locale';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    const timer = window.setTimeout(() => {
      frameReady = null;
      frame.remove();
      reject(new Error("Le module de conversion HEIC ne s'est pas chargé. Rechargez la page, puis réessayez."));
    }, LOAD_TIMEOUT_MS);
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; id?: number } | null;
      if (data?.type === 'docusur-heic-ready') {
        window.clearTimeout(timer);
        resolve(frame);
      } else if (data?.type === 'docusur-heic-result' && typeof data.id === 'number') {
        const done = pending.get(data.id);
        if (done) {
          pending.delete(data.id);
          done(data as ResultMessage);
        }
      }
    });
    document.body.appendChild(frame);
  });
  return frameReady;
}

/** Convertit un fichier HEIC/HEIF en une ou plusieurs images JPEG (rafale, Live Photo). */
export async function heicToJpegBlobs(file: Blob, quality: number): Promise<Blob[]> {
  const frame = await loadFrame();
  const buffer = await file.arrayBuffer();
  const id = ++sequence;
  const result = await new Promise<ResultMessage>((resolve) => {
    pending.set(id, resolve);
    frame.contentWindow?.postMessage({ type: 'docusur-heic', id, buffer, quality }, window.location.origin, [buffer]);
  });
  if (!result.ok || !result.buffers?.length) throw new Error(result.error || 'conversion impossible');
  return result.buffers.map((b) => new Blob([b], { type: 'image/jpeg' }));
}
