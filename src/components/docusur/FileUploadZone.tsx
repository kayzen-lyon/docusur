import { useState, useRef, useCallback } from 'react';
import { Upload, X, FileText, Image } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatFileSize } from '@/lib/pdf/download';
import type { ToolConfig } from '@/lib/pdf/types';

interface FileUploadZoneProps {
  config: ToolConfig;
  files: File[];
  onFilesChange: (files: File[]) => void;
}

/** Extensions autorisées par l'outil, en minuscules (« .pdf,.PNG » → [".pdf", ".png"]). */
function allowedExtensions(accept: string): string[] {
  return accept
    .split(',')
    .map((ext) => ext.trim().toLowerCase())
    .filter((ext) => ext.startsWith('.'));
}

function isAccepted(file: File, extensions: string[]): boolean {
  if (extensions.length === 0) return true;
  const name = file.name.toLowerCase();
  return extensions.some((ext) => name.endsWith(ext));
}

export const FileUploadZone = ({ config, files, onFilesChange }: FileUploadZoneProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const formats = config.accept.replace(/\./g, '').toUpperCase();

  // Le glisser-déposer contourne l'attribut `accept` de l'input : le type est
  // donc revérifié ici, pour le dépôt comme pour la sélection.
  const handleFiles = useCallback((newFiles: FileList | null) => {
    if (!newFiles) return;
    const extensions = allowedExtensions(config.accept);
    const incoming = Array.from(newFiles);
    const accepted = incoming.filter((f) => isAccepted(f, extensions));
    setRejected(incoming.filter((f) => !isAccepted(f, extensions)).map((f) => f.name));
    if (accepted.length === 0) return;
    const max = config.maxFiles || 50;
    const merged = config.multiple ? [...files, ...accepted].slice(0, max) : accepted.slice(0, 1);
    onFilesChange(merged);
  }, [files, config, onFilesChange]);

  const removeFile = (index: number) => {
    onFilesChange(files.filter((_, i) => i !== index));
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const openPicker = () => inputRef.current?.click();

  const isImage = (f: File) => f.type.startsWith('image/');

  return (
    <div className="space-y-4">
      {/* Vrai bouton : focalisable et activable au clavier (Entrée, Espace).
          L'input fichier reste hors de l'ordre de tabulation. */}
      <button
        type="button"
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={openPicker}
        aria-describedby="depot-aide"
        className={`relative w-full cursor-pointer bg-card p-10 rounded-2xl border-2 border-dashed transition-colors duration-300 flex flex-col items-center justify-center text-center gap-5 ${
          isDragging ? 'border-primary bg-primary/5' : 'border-border-strong/60 hover:border-primary'
        }`}
      >
        <motion.span
          animate={{ y: isDragging ? -12 : [0, -6, 0] }}
          transition={isDragging ? { duration: 0.2 } : { duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="w-20 h-20 bg-secondary rounded-full flex items-center justify-center"
        >
          <Upload className="w-8 h-8 text-primary" aria-hidden="true" />
        </motion.span>
        <span className="block">
          <span className="block font-display text-xl font-bold text-navy mb-1">
            {isDragging ? 'Lâchez vos fichiers ici' : 'Déposez vos fichiers ici'}
          </span>
          <span id="depot-aide" className="block text-muted-foreground text-sm">
            ou cliquez pour parcourir • {formats}
            {config.multiple && config.minFiles && ` • Min. ${config.minFiles} fichiers`}
          </span>
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={config.accept}
        multiple={config.multiple}
        onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {rejected.length > 0 && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {rejected.length === 1 ? 'Fichier ignoré' : 'Fichiers ignorés'} ({rejected.join(', ')}) : cet outil accepte
          uniquement {formats}.
        </p>
      )}

      <AnimatePresence>
        {files.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-2"
            aria-label="Fichiers sélectionnés"
          >
            {files.map((file, i) => (
              <motion.li
                key={`${file.name}-${i}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex items-center gap-3 bg-card p-3 rounded-xl border border-border"
              >
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                  {isImage(file)
                    ? <Image className="w-5 h-5 text-trust-blue" aria-hidden="true" />
                    : <FileText className="w-5 h-5 text-trust-blue" aria-hidden="true" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(i)}
                  aria-label={`Retirer ${file.name}`}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};
