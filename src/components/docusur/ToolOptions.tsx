import { useState } from 'react';
import type { ToolOption } from '@/lib/pdf/types';
import { passwordStrength } from '@/lib/pdf/shared';
import { SignatureField } from './SignatureField';

interface ToolOptionsProps {
  options: ToolOption[];
  values: Record<string, string | number>;
  onChange: (values: Record<string, string | number>) => void;
}

const FIELD_CLASS =
  'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30';

const STRENGTH_CLASS: Record<string, string> = {
  faible: 'text-bright-red',
  moyen: 'text-muted-foreground',
  fort: 'text-emerald',
};

/** Ramène une saisie numérique dans [min, max] ; un champ vide reste vide. */
function clampNumber(raw: string, opt: ToolOption): string | number {
  if (raw.trim() === '') return '';
  const value = Number(raw);
  if (!Number.isFinite(value)) return '';
  return Math.min(opt.max ?? Infinity, Math.max(opt.min ?? -Infinity, value));
}

export const ToolOptions = ({ options, values, onChange }: ToolOptionsProps) => {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const update = (key: string, value: string | number) => {
    onChange({ ...values, [key]: value });
  };

  const current = (opt: ToolOption): string | number => values[opt.key] ?? opt.defaultValue ?? '';

  const isVisible = (opt: ToolOption): boolean => {
    if (!opt.showIf) return true;
    const controller = options.find((candidate) => candidate.key === opt.showIf?.key);
    const controllerValue = String(values[opt.showIf.key] ?? controller?.defaultValue ?? '');
    return opt.showIf.equals.includes(controllerValue);
  };

  return (
    <div className="bg-card p-6 rounded-2xl border border-border space-y-4">
      <h3 className="font-semibold text-foreground text-sm uppercase tracking-wider">Options</h3>
      {options.filter(isVisible).map((opt) => {
        const id = `opt-${opt.key}`;
        const hintId = opt.hint ? `${id}-aide` : undefined;
        const value = current(opt);

        if (opt.type === 'checkbox') {
          return (
            <div key={opt.key} className="space-y-1.5">
              <div className="flex items-start gap-3">
                <input
                  id={id}
                  type="checkbox"
                  checked={value === 'oui'}
                  onChange={(e) => update(opt.key, e.target.checked ? 'oui' : 'non')}
                  aria-describedby={hintId}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <label htmlFor={id} className="text-sm font-medium text-foreground">{opt.label}</label>
              </div>
              {opt.hint && <p id={hintId} className="text-xs text-muted-foreground">{opt.hint}</p>}
            </div>
          );
        }

        const strength = opt.type === 'password' && opt.strength ? passwordStrength(String(value)) : null;

        return (
          <div key={opt.key} className="space-y-1.5">
            {opt.type === 'signature' ? (
              <span id={`${id}-label`} className="block text-sm font-medium text-foreground">{opt.label}</span>
            ) : (
              <label htmlFor={id} className="block text-sm font-medium text-foreground">
                {opt.label}
                {opt.required && <span className="text-bright-red" aria-hidden="true"> *</span>}
              </label>
            )}

            {opt.type === 'select' && (
              <select
                id={id}
                value={String(value)}
                onChange={(e) => update(opt.key, e.target.value)}
                aria-describedby={hintId}
                className={FIELD_CLASS}
              >
                {opt.choices?.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            )}

            {opt.type === 'text' && (
              <input
                id={id}
                type="text"
                value={String(value)}
                onChange={(e) => update(opt.key, e.target.value)}
                placeholder={opt.placeholder}
                required={opt.required}
                aria-required={opt.required || undefined}
                aria-describedby={hintId}
                className={FIELD_CLASS}
              />
            )}

            {opt.type === 'password' && (
              <>
                <div className="flex gap-2">
                  <input
                    id={id}
                    type={revealed[opt.key] ? 'text' : 'password'}
                    value={String(value)}
                    onChange={(e) => update(opt.key, e.target.value)}
                    placeholder={opt.placeholder}
                    required={opt.required}
                    aria-required={opt.required || undefined}
                    aria-describedby={[hintId, strength ? `${id}-robustesse` : undefined].filter(Boolean).join(' ') || undefined}
                    autoComplete="new-password"
                    spellCheck={false}
                    className={FIELD_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => setRevealed((state) => ({ ...state, [opt.key]: !state[opt.key] }))}
                    aria-pressed={Boolean(revealed[opt.key])}
                    aria-controls={id}
                    className="shrink-0 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {revealed[opt.key] ? 'Masquer' : 'Afficher'}
                  </button>
                </div>
                {strength && (
                  <p id={`${id}-robustesse`} aria-live="polite" className={`text-xs ${STRENGTH_CLASS[strength.level] ?? 'text-muted-foreground'}`}>
                    {strength.label}
                  </p>
                )}
              </>
            )}

            {opt.type === 'signature' && (
              <div role="group" aria-labelledby={`${id}-label`}>
                <SignatureField onChange={(dataUrl) => update(opt.key, dataUrl)} />
              </div>
            )}

            {opt.type === 'number' && (
              <input
                id={id}
                type="number"
                inputMode="decimal"
                value={value}
                // Un champ vidé reste vide (Number('') valait 0) : le
                // traitement retombe alors sur la valeur par défaut.
                onChange={(e) => update(opt.key, e.target.value === '' ? '' : Number(e.target.value))}
                // Les attributs min/max n'empêchent pas la saisie au clavier :
                // on borne la valeur en quittant le champ.
                onBlur={(e) => {
                  const clamped = clampNumber(e.target.value, opt);
                  if (clamped !== value) update(opt.key, clamped);
                }}
                min={opt.min}
                max={opt.max}
                step={opt.step}
                placeholder={opt.placeholder ?? (opt.defaultValue !== undefined ? String(opt.defaultValue) : undefined)}
                aria-describedby={hintId}
                className={FIELD_CLASS}
              />
            )}

            {opt.type === 'range' && (
              <div className="flex items-center gap-3">
                <input
                  id={id}
                  type="range"
                  value={Number(value === '' ? opt.min ?? 0 : value)}
                  onChange={(e) => update(opt.key, Number(e.target.value))}
                  min={opt.min}
                  max={opt.max}
                  step={opt.step ?? 1}
                  aria-valuetext={`${value}${opt.unit ? ' ' + opt.unit : ''}`}
                  aria-describedby={hintId}
                  className="w-full accent-primary"
                />
                <output htmlFor={id} className="w-16 shrink-0 text-right text-sm tabular-nums text-foreground">
                  {value}{opt.unit ? ` ${opt.unit}` : ''}
                </output>
              </div>
            )}

            {opt.type === 'color' && (
              <div className="flex items-center gap-3">
                <input
                  id={id}
                  type="color"
                  value={String(value || '#000000')}
                  onChange={(e) => update(opt.key, e.target.value)}
                  aria-describedby={hintId}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-background p-1 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <span className="text-sm tabular-nums text-muted-foreground">{String(value || '#000000').toUpperCase()}</span>
              </div>
            )}

            {opt.hint && <p id={hintId} className="text-xs text-muted-foreground">{opt.hint}</p>}
          </div>
        );
      })}
    </div>
  );
};
