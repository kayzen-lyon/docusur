import { traiter, type Image, type Reglages } from './traitement';

export interface Demande { numero: number; image: Image; reglages: Reglages }
export type Reponse = { numero: number; image: Image } | { numero: number; erreur: string };

self.onmessage = ({ data }: MessageEvent<Demande>) => {
  const repondre = self.postMessage.bind(self) as (message: Reponse, transfert?: Transferable[]) => void;
  try {
    const image = traiter(data.image, data.reglages);
    repondre({ numero: data.numero, image }, [image.donnees.buffer as ArrayBuffer]);
  } catch (erreur) {
    repondre({ numero: data.numero, erreur: erreur instanceof Error ? erreur.message : String(erreur) });
  }
};
