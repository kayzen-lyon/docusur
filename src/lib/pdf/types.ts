export interface ProcessedFile {
  blob: Blob;
  filename: string;
  preview?: string; // data URL for image previews
}

export interface ProcessedResult {
  files: ProcessedFile[];
  message?: string;
}

export type ProgressCallback = (progress: number, status?: string) => void;

export type ProcessorFn = (
  files: File[],
  onProgress: ProgressCallback,
  options?: Record<string, string | number>,
  /** Arrête le traitement, pour les outils qui le permettent. */
  signal?: AbortSignal,
) => Promise<ProcessedResult>;

export interface ToolOption {
  /**
   * `checkbox` stocke « oui » / « non » ; `color` une couleur « #rrggbb » ;
   * `range` un nombre choisi au curseur entre `min` et `max`.
   */
  type: 'select' | 'text' | 'password' | 'number' | 'signature' | 'checkbox' | 'color' | 'range';
  key: string;
  label: string;
  placeholder?: string;
  choices?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  /** Unité affichée à côté de la valeur d'un curseur (« % », « ° »…). */
  unit?: string;
  defaultValue?: string | number;
  required?: boolean;
  /** Aide affichée sous le champ. */
  hint?: string;
  /** N'afficher l'option que si une autre option a l'une de ces valeurs. */
  showIf?: { key: string; equals: string[] };
  /** Champ mot de passe : afficher une indication de robustesse. */
  strength?: boolean;
  /**
   * Donnée personnelle ou secret possible : jamais écrite dans une recette
   * d'automatisation ni dans un export, toujours demandée au lancement.
   * Les champs `password` et `signature` le sont d'office.
   */
  sensitive?: boolean;
}

export interface ToolConfig {
  accept: string;
  multiple: boolean;
  minFiles?: number;
  maxFiles?: number;
  available: boolean;
  comingSoonMessage?: string;
  options?: ToolOption[];
  /** Outil générateur : aucun fichier d'entrée requis (ex. QR code, PDF de test). */
  noInput?: boolean;
  /** Éditeur à interface propre (`noInput`) qui sait pourtant ouvrir un fichier transmis par le catalogue. */
  opensFile?: boolean;
  /**
   * Ce que l'outil ne fait pas, à savoir avant de l'utiliser (ex. mise en page
   * non conservée). Affiché sur la page de l'outil et repris dans sa FAQ.
   */
  limitation?: string;
}
