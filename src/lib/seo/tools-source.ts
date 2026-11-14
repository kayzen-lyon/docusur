/**
 * Lit la liste des outils dans le texte de `src/constants/tools.ts`, sans
 * l'exécuter : ce fichier importe des icônes React, que les scripts de build
 * (sitemap, prérendu, llms.txt) n'ont pas à charger.
 *
 * La lecture tolère guillemets simples, doubles ou inversés, propriétés dans
 * n'importe quel ordre et objets sur plusieurs lignes. Un test compare son
 * résultat à la vraie liste importée : si le format du fichier change au
 * point de la tromper, `npm test` échoue.
 */
import type { SeoTool } from "./routes.ts";

const QUOTES = ['"', "'", "`"];

/** Découpe le tableau `tools` en littéraux d'objet de premier niveau. */
function splitObjectLiterals(source: string): string[] {
  const start = source.search(/export\s+const\s+tools\b/);
  if (start === -1) throw new Error("tools.ts : `export const tools` introuvable.");
  const open = source.indexOf("[", source.indexOf("=", start));
  if (open === -1) throw new Error("tools.ts : tableau des outils introuvable.");

  const objects: string[] = [];
  let depth = 0;
  let objectStart = -1;
  let quote: string | null = null;

  for (let i = open + 1; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = null;
      continue;
    }
    if (QUOTES.includes(char)) {
      quote = char;
    } else if (char === "/" && source[i + 1] === "/") {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end;
    } else if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 1;
    } else if (char === "{") {
      if (depth === 0) objectStart = i;
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0 && objectStart !== -1) {
        objects.push(source.slice(objectStart, i + 1));
        objectStart = -1;
      }
    } else if (char === "]" && depth === 0) {
      break;
    }
  }
  return objects;
}

function unescape(raw: string): string {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|.)/g, (_match, sequence: string) => {
    if (sequence.startsWith("u{")) return String.fromCodePoint(parseInt(sequence.slice(2, -1), 16));
    if (sequence.length === 5 && sequence[0] === "u") return String.fromCharCode(parseInt(sequence.slice(1), 16));
    if (sequence === "n") return "\n";
    if (sequence === "t") return "\t";
    return sequence;
  });
}

function readString(literal: string, key: string): string | undefined {
  const pattern = new RegExp(`\\b${key}\\s*:\\s*(["'\`])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`, "s");
  const match = pattern.exec(literal);
  return match ? unescape(match[2]) : undefined;
}

export function parseToolsSource(source: string): SeoTool[] {
  const tools = splitObjectLiterals(source).map((literal) => {
    const id = readString(literal, "id");
    const name = readString(literal, "name");
    const description = readString(literal, "description");
    const category = readString(literal, "category");
    if (!id || !name || description === undefined || !category) {
      throw new Error(`tools.ts : outil illisible (${literal.slice(0, 80)}…).`);
    }
    return { id, name, description, category };
  });

  if (tools.length === 0) throw new Error("tools.ts : aucun outil trouvé.");
  const duplicate = tools.find((tool, index) => tools.findIndex((other) => other.id === tool.id) !== index);
  if (duplicate) throw new Error(`tools.ts : identifiant en double (${duplicate.id}).`);
  return tools;
}
