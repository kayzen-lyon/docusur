import { useEffect } from "react";
import { commander } from "@/lib/bureau/fenetre";
import { useThemeMode } from "../ThemeToggle";
import { CloseDialog } from "./CloseDialog";
import { AppContextMenu } from "./ContextMenu";
import { DownloadToasts } from "./DownloadToasts";
import { ScrollBar } from "./ScrollBar";
import { TitleBar } from "./TitleBar";
import "./bureau.css";

/** Raccourcis du navigateur sans objet dans une application : recharger, imprimer la page, enregistrer, source. */
const isBrowserShortcut = (event: KeyboardEvent) =>
  event.key === "F5" || (event.ctrlKey && !event.altKey && ["r", "p", "s", "u", "j"].includes(event.key.toLowerCase()));

/** Tout ce que l'application Windows ajoute au site. */
export default function Bureau() {
  const theme = useThemeMode();
  useEffect(() => { void commander("theme", theme === "dark" ? 1 : 0); }, [theme]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (isBrowserShortcut(event)) event.preventDefault(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <TitleBar />
      <ScrollBar />
      <DownloadToasts />
      <CloseDialog />
      <AppContextMenu />
    </>
  );
}
