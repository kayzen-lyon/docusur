import { useCallback, useEffect, useState } from "react";
import { accesDocuments, listerDocuments, type DocumentLocal } from "@/lib/mobile/documents";

/** Documents de l'application, relus après un enregistrement et au retour dans l'application. */
export function useDocuments() {
  const [documents, setDocuments] = useState<DocumentLocal[] | null>(null);
  const [refuse, setRefuse] = useState(false);
  // Demander l'autorisation reste un choix de l'utilisateur, jamais une surprise à l'ouverture.
  const lire = useCallback(async (demander: boolean) => {
    const accorde = await accesDocuments(demander);
    setRefuse(!accorde);
    setDocuments(accorde ? await listerDocuments() : []);
  }, []);
  const relire = useCallback(() => { void lire(false); }, [lire]);
  const autoriser = useCallback(() => { void lire(true); }, [lire]);

  useEffect(() => {
    relire();
    window.addEventListener("docusur:enregistre", relire);
    document.addEventListener("visibilitychange", relire);
    return () => {
      window.removeEventListener("docusur:enregistre", relire);
      document.removeEventListener("visibilitychange", relire);
    };
  }, [relire]);

  return { documents, refuse, relire, autoriser };
}
