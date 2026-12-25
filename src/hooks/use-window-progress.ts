import { useEffect, useRef } from "react";
import { commander } from "@/lib/bureau/fenetre";

/**
 * Application Windows : avancement dans la barre des tâches, confirmation avant
 * de fermer, et icône qui clignote si l'on est ailleurs quand c'est fini.
 */
export function useWindowProgress(running: boolean, finished: boolean, progress: number) {
  const percent = Math.max(0, Math.min(100, Math.round(progress)));
  const wasRunning = useRef(false);

  useEffect(() => {
    if (!running) return;
    wasRunning.current = true;
    void commander("progression", percent);
  }, [running, percent]);

  useEffect(() => {
    if (running || !wasRunning.current) return;
    wasRunning.current = false;
    void commander("repos", finished ? 1 : 0);
  }, [running, finished]);

  useEffect(
    () => () => {
      if (wasRunning.current) void commander("repos", 0);
      wasRunning.current = false;
    },
    [],
  );
}
