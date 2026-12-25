import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Lecture } from "@/lib/mobile/lecture";
import { arreterTraitement, creerPage, PhotoIllisible, reglerPage, reprendreTraitement, type PageScan } from "@/lib/mobile/pages";
import type { Reglages } from "@/lib/mobile/traitement";
import { moveItem } from "@/lib/ux/file-intake";
import { clearHandoff, peekHandoff } from "@/lib/ux/handoff";
import { useEtape } from "../use-etape";
import { Capture, type Mode } from "./Capture";
import { Pages } from "./Pages";
import { Recadrage } from "./Recadrage";
import { Resultat } from "./Resultat";

// Pages pas encore enregistrées. Quitter le scanner par mégarde (touche Retour,
// changement d'écran) ne doit pas les faire perdre : on les retrouve en revenant.
// Elles restent en mémoire vive et disparaissent avec l'application.
let brouillon: PageScan[] = [];
/** Un PDF du brouillon a été enregistré : plus rien à garder en quittant. */
let enregistre = false;
/** Scanner affiché : les photos encore en traitement lui parviennent, même s'il a été rouvert entre-temps. */
let abonne: ((pages: PageScan[]) => void) | null = null;
/** Place du scanner dans l'historique, pour en sortir sans y revenir par la touche Retour. */
let entree = 0;

const indice = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const etapeCourante = () => new URLSearchParams(window.location.search).get("etape");

function vider() {
  brouillon.forEach((page) => URL.revokeObjectURL(page.url));
  brouillon = [];
  enregistre = false;
}

export default function Scanner() {
  const navigate = useNavigate();
  const [parametres] = useSearchParams();
  const { etape, ouvrir, fermer } = useEtape();
  const [pages, setPages] = useState<PageScan[]>(() => brouillon);
  const [mode, setMode] = useState<Mode>(parametres.get("mode") === "texte" ? "texte" : "pdf");
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [enCours, setEnCours] = useState(0);
  const [erreur, setErreur] = useState("");
  const monte = useRef(true);

  const poser = useCallback((suite: (pages: PageScan[]) => PageScan[]) => {
    brouillon = suite(brouillon);
    enregistre = false;
    abonne?.(brouillon);
  }, []);

  /** Va aux pages, en refermant l'appareil photo s'il a été ouvert depuis elles. */
  const montrerPages = useCallback((remplacer = false) => {
    const actuelle = etapeCourante();
    if (actuelle === "pages") return;
    if (actuelle === "camera" && !remplacer && indice() > entree) fermer();
    else ouvrir("pages", remplacer);
  }, [fermer, ouvrir]);

  const sortir = () => {
    if (entree > 0) navigate(entree - 1 - indice());
    else navigate("/", { replace: true });
  };

  const recevoir = useCallback(async (photos: Blob[], choisi: Mode, remplacer = false) => {
    setErreur("");
    setEnCours((n) => n + 1);
    let ajoutees = 0;
    let illisibles = 0;
    let echecs = 0;
    for (const photo of photos) {
      try {
        const page = await creerPage(photo);
        poser((liste) => [...liste, page]);
        ajoutees++;
      } catch (raison) {
        if (raison instanceof PhotoIllisible) illisibles++;
        else echecs++;
      }
    }
    // Scanner quitté entre-temps : les pages sont dans le brouillon, on ne change pas d'écran.
    if (!monte.current) return;
    setEnCours((n) => n - 1);
    if (illisibles > 0) setErreur(illisibles > 1 ? `${illisibles} photos illisibles, ignorées` : "Photo illisible : utilisez un JPG ou un PNG");
    else if (echecs > 0) setErreur("Le redressement n'a pas abouti. Réessayez.");
    if (ajoutees === 0) return;
    // Une photo pour lire son texte : la lecture part tout de suite.
    if (choisi === "texte" && brouillon.length === 1) ouvrir("texte", remplacer);
    else if (remplacer || photos.length > 1 || choisi === "texte") montrerPages(remplacer);
  }, [montrerPages, ouvrir, poser]);

  useEffect(() => {
    monte.current = true;
    if (!etapeCourante()) entree = indice();
    reprendreTraitement();
    abonne = (suite) => { setPages(suite); setLecture(null); };
    setPages(brouillon);
    const photos = peekHandoff("scanner");
    clearHandoff();
    if (photos.length > 0) void recevoir(photos, "pdf", true);
    return () => {
      monte.current = false;
      abonne = null;
      arreterTraitement();
      if (enregistre) vider();
    };
    // Une seule fois, à l'ouverture du scanner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const regler = async (page: PageScan, reglages: Reglages) => {
    setErreur("");
    setEnCours((n) => n + 1);
    try {
      const suite = await reglerPage(page, reglages);
      poser((liste) => liste.map((p) => (p.id === page.id ? suite : p)));
    } catch {
      if (monte.current) setErreur("Cette retouche n'a pas abouti. Réessayez.");
    } finally {
      if (monte.current) setEnCours((n) => n - 1);
    }
  };

  const supprimer = (page: PageScan) => {
    poser((liste) => liste.filter((p) => p.id !== page.id));
    URL.revokeObjectURL(page.url);
  };

  const aRecadrer = etape?.startsWith("recadrer:") ? pages.find((page) => page.id === etape.slice(9)) : undefined;

  if (aRecadrer) {
    return <Recadrage photo={aRecadrer.photo} coins={aRecadrer.reglages.coins} valider={(coins) => { fermer(); void regler(aRecadrer, { ...aRecadrer.reglages, coins }); }} />;
  }
  if (pages.length > 0 && etape === "pages") {
    return (
      <Pages pages={pages} mode={mode} occupe={enCours > 0} erreur={erreur} regler={regler} supprimer={supprimer}
        recadrer={(page) => ouvrir(`recadrer:${page.id}`)}
        deplacer={(depuis, vers) => poser((liste) => moveItem(liste, depuis, vers))}
        ajouter={() => ouvrir("camera")}
        produire={(choisi) => { setMode(choisi); ouvrir(choisi); }} />
    );
  }
  if (pages.length > 0 && (etape === "pdf" || etape === "texte")) {
    return (
      <Resultat key={etape} pages={pages} mode={etape} lecture={lecture} garderLecture={setLecture}
        changerMode={(choisi) => ouvrir(choisi)}
        marquerEnregistre={() => { enregistre = true; }}
        terminer={() => { enregistre = true; sortir(); }} />
    );
  }
  return (
    <Capture mode={mode} changerMode={setMode} nombre={pages.length} derniere={pages[pages.length - 1]?.url} occupe={enCours > 0} erreur={erreur}
      recevoir={(photos) => void recevoir(photos, mode)} terminer={() => montrerPages()} quitter={sortir} />
  );
}
