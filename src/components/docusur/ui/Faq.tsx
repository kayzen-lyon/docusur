import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export interface FaqEntry {
  question: string;
  answer: ReactNode;
}

interface FaqProps {
  items: FaqEntry[];
  /** Ouvre la première question au chargement. */
  openFirst?: boolean;
  className?: string;
}

/**
 * Accordéon bâti sur <details>/<summary> : état, clavier et annonce aux
 * lecteurs d'écran sont fournis par le navigateur, sans JavaScript.
 */
export function Faq({ items, openFirst = false, className = "" }: FaqProps) {
  return (
    <div className={`border-t border-border ${className}`.trim()}>
      {items.map((item, index) => (
        <details key={item.question} className="faq-item group border-b border-border" {...(openFirst && index === 0 ? { open: true } : {})}>
          <summary className="flex min-h-14 items-center justify-between gap-4 rounded-lg py-4 text-left font-display text-base font-semibold text-navy transition-colors hover:text-primary md:text-lg">
            <span>{item.question}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-primary transition-colors duration-300 group-open:bg-primary group-open:text-primary-foreground">
              <ChevronDown
                className="h-4 w-4 transition-transform duration-300 ease-apple group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </span>
          </summary>
          <div className="faq-answer measure pb-6 pr-10 text-[15px] leading-relaxed text-muted-foreground [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_strong]:text-foreground">
            {item.answer}
          </div>
        </details>
      ))}
    </div>
  );
}
