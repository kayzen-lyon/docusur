import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Reveal } from "../ui/Reveal";

interface FinalCtaProps {
  title: ReactNode;
  text: ReactNode;
  secondary?: { to: string; label: string };
}

/** Appel à l'action de fin de page, sur bandeau navy. */
export function FinalCta({ title, text, secondary }: FinalCtaProps) {
  return (
    <section className="band-navy section-y text-center">
      <Reveal className="mx-auto max-w-3xl px-4 md:px-6">
        <h2 className="mb-5">{title}</h2>
        <p className="mx-auto mb-10 max-w-xl text-lg leading-relaxed text-white/75">{text}</p>
        <div className="flex flex-col justify-center gap-4 sm:flex-row">
          <Link to="/outils" className="btn btn-lg btn-primary">
            Ouvrir les outils <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {secondary && (
            <Link to={secondary.to} className="btn btn-lg btn-on-dark">
              {secondary.label}
            </Link>
          )}
        </div>
      </Reveal>
    </section>
  );
}
