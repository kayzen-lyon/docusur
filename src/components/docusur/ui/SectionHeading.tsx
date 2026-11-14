import type { ReactNode } from "react";

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "left" | "center";
  id?: string;
  /** Sur un bandeau navy : surtitre doré, chapeau blanc translucide. */
  onDark?: boolean;
  className?: string;
}

/** En-tête de section : surtitre, titre de niveau 2, chapeau facultatif. */
export function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "center",
  id,
  onDark = false,
  className = "",
}: SectionHeadingProps) {
  const centered = align === "center";
  return (
    <div className={`${centered ? "mx-auto text-center" : ""} max-w-3xl ${className}`.trim()}>
      <p className={`eyebrow mb-3 ${onDark ? "!text-gold-bright" : ""}`}>{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      {lead && (
        <p
          className={`mt-4 text-base md:text-lg leading-relaxed ${onDark ? "text-white/75" : "text-muted-foreground"} ${
            centered ? "mx-auto" : ""
          } max-w-2xl`}
        >
          {lead}
        </p>
      )}
    </div>
  );
}
