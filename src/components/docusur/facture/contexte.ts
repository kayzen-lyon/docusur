import { createContext } from "react";
import type { Erreurs } from "@/lib/facture/controle";

/** Préfixe des identifiants de champs et erreurs en cours, partagés par tout le formulaire. */
export const ContexteFormulaire = createContext<{ prefixe: string; erreurs: Erreurs }>({ prefixe: "facture", erreurs: {} });
