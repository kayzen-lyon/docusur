import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { tools } from "@/constants/tools";
import { COMPANY, CONTACT_MAILTO } from "@/lib/site";
import { FEATURED_APPS, GROUP_LINKS } from "@/lib/group";
import { POPULAR_TOOLS } from "./sections/categories";
import { METIERS, metierPath } from "@/lib/seo/metiers";
import { BackToTop } from "./ui/BackToTop";
import { BrandEmblem } from "./ui/BrandEmblem";
import { InViewGroup, delayVar } from "./ui/InViewGroup";

/* Titres de groupe en casse normale, comme sur www : pas de petites capitales
   espacées sur chaque bloc. */
const GROUP_TITLE = "font-display text-sm font-semibold text-white";
const COLUMN_LINK =
  "flex min-h-11 items-center text-sm text-white/75 transition-colors duration-150 hover:text-white sm:min-h-8";

interface FooterLink {
  label: string;
  to?: string;
  href?: string;
  /** Site tiers : s'ouvre dans un nouvel onglet. */
  newTab?: boolean;
}

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Outils",
    links: [
      ...POPULAR_TOOLS.map((tool) => ({ label: tool.name, to: `/outils/${tool.id}` })),
      { label: `Les ${tools.length} outils`, to: "/outils" },
    ],
  },
  {
    title: "Par métier",
    links: [
      ...METIERS.map((m) => ({ label: m.label, to: metierPath(m.slug) })),
      { label: "Tous les métiers", to: "/metiers" },
    ],
  },
  {
    title: "DocuSûr",
    links: [
      { label: "Accueil", to: "/" },
      { label: "Automatisations", to: "/automatisations" },
      { label: "Installer l'application", to: "/installer" },
      { label: "Tarifs", to: "/tarifs" },
      { label: "Sécurité", to: "/securite" },
      { label: "À propos", to: "/a-propos" },
    ],
  },
  {
    title: "Groupe KAYZEN",
    links: [
      { label: "Site KAYZEN", href: GROUP_LINKS.home },
      { label: "Services", href: GROUP_LINKS.services },
      { label: "Produits", href: GROUP_LINKS.products },
      { label: "Portfolio", href: GROUP_LINKS.portfolio },
      { label: "Méthode", href: GROUP_LINKS.method },
      { label: "Code source", href: COMPANY.sourceCode, newTab: true },
    ],
  },
];

const LEGAL_LINKS = [
  { label: "Mentions légales", to: "/mentions-legales" },
  { label: "Confidentialité", to: "/politique-de-confidentialite" },
  { label: "CGU", to: "/cgv" },
  { label: "Licences open source", to: "/licences" },
];

/** Documents communs à toutes les applications KAYZEN (offre KAYZEN Perso), publiés sur kayzen-lyon.com. */
const CONTRACT_LINKS = [
  { label: "CGV des applications", href: "https://www.kayzen-lyon.com/cgv-applications" },
  { label: "Confidentialité", href: "https://www.kayzen-lyon.com/applications/confidentialite" },
  { label: "Renoncer au contrat ici", href: "https://www.kayzen-lyon.com/applications/renoncer" },
  { label: "Résilier votre contrat", href: "https://www.kayzen-lyon.com/applications/resilier" },
];

const LEGAL_LINK = "inline-flex min-h-11 items-center text-xs text-white/75 transition-colors hover:text-white";

/**
 * Pied de page en ligne, même construction que celui de www (guide
 * « footer et animations KAYZEN ») : bande contact sur une ligne, six
 * applications phares en vignettes, marque et plan du site, liens légaux dans
 * la barre du bas. Une information n'apparaît qu'une fois.
 */
export function Footer() {
  const year = new Date().getFullYear();

  return (
    <>
      <footer className="site-footer bg-navy-deep text-white">
        {/* Avis demandé à tous, sans contrepartie : la gratuité ne dépend jamais d'un avis (règles de Google). */}
        <div className="border-b border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
            <p className="max-w-3xl text-sm leading-relaxed text-white/80">
              <strong className="font-semibold text-white">{"DocuSûr est gratuit au quotidien, et vos fichiers restent dans votre navigateur."}</strong> {"Ce site vous a été utile ? Votre avis Google, positif ou non, aide d'autres personnes à nous découvrir."}
            </p>
            <div className="flex shrink-0 flex-wrap gap-x-6">
              <a href="https://www.kayzen-lyon.com/avis-google" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-bright underline underline-offset-4 transition-colors hover:text-white">
                {"Laisser un avis Google"} <span className="sr-only">{"(nouvel onglet)"}</span>
              </a>
              <a href="https://www.kayzen-lyon.com/produits" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-bright underline underline-offset-4 transition-colors hover:text-white">
                {"Tous les outils KAYZEN"} <span className="sr-only">{"(nouvel onglet)"}</span>
              </a>
            </div>
          </div>
        </div>
        <div className="border-b border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-8">
              <a
                href={CONTACT_MAILTO}
                className="break-words font-display text-lg font-semibold tracking-tight text-white transition-colors hover:text-gold-bright md:text-xl"
              >
                {COMPANY.email}
              </a>
              <a
                href={COMPANY.phoneHref}
                className="font-display text-lg font-semibold tracking-tight text-white/75 transition-colors hover:text-white md:text-xl"
              >
                {COMPANY.phoneDisplay}
              </a>
            </div>
            <a href={GROUP_LINKS.contact} className="btn btn-md btn-primary group shrink-0 self-start lg:self-auto">
              Contact
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </a>
          </div>
        </div>

        <InViewGroup className="mx-auto max-w-7xl px-6 pb-8 pt-12">
          <nav aria-label="Applications KAYZEN" className="rv-clip" style={delayVar(0)}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-display text-xl font-bold tracking-tight text-white">Nos applications</p>
                <p className="mt-1 max-w-xl text-sm text-white/65">
                  Des applications conçues par l'équipe KAYZEN, avec un accès direct aux versions disponibles.
                </p>
              </div>
              <a
                href={GROUP_LINKS.products}
                className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-gold-bright transition-colors hover:text-white"
              >
                <span className="link-grow">Produits</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-apple group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
              {FEATURED_APPS.map((app) => (
                <li key={app.id}>
                  <a
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition-colors duration-200 hover:border-gold-bright/50 focus-visible:border-gold-bright"
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-white/5">
                      <img
                        src={app.thumb}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={400}
                        height={225}
                        className="h-full w-full object-cover object-top transition-transform duration-500 ease-apple group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <span className="min-w-0 text-sm font-medium leading-tight text-white/90 group-hover:text-white">{app.name}</span>
                      <ArrowUpRight className="ml-auto hidden h-3.5 w-3.5 shrink-0 text-white/40 transition-colors group-hover:text-white sm:block" aria-hidden="true" />
                      <span className="sr-only">(nouvel onglet)</span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-12 grid grid-cols-1 gap-10 border-t border-white/10 pt-10 lg:grid-cols-12 lg:gap-8">
            <div className="rv-pop lg:col-span-4" style={delayVar(0.1)}>
              <Link to="/" className="group inline-flex items-center gap-2.5" aria-label="DocuSûr — accueil">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white">
                  <BrandEmblem size={30} />
                </span>
                <span className="font-display text-xl font-extrabold tracking-tight text-white">DocuSûr</span>
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">
                Vos fichiers ne quittent pas votre appareil. Une boîte à outils pour PDF, images et documents Office,
                éditée par {COMPANY.name}.
              </p>
              <div className="mt-5">
                <Link
                  to="/outils"
                  className="inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/10 px-4 font-display text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  {tools.length} outils gratuits, sans compte
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
              {COLUMNS.map((column, index) => (
                <nav key={column.title} aria-label={column.title} className="rv-pop" style={delayVar(0.16 + index * 0.08)}>
                  <p className={`${GROUP_TITLE} mb-2`}>{column.title}</p>
                  <ul>
                    {column.links.map((link) => (
                      <li key={link.label}>
                        {link.to ? (
                          <Link to={link.to} className={COLUMN_LINK}>
                            <span className="link-grow">{link.label}</span>
                          </Link>
                        ) : (
                          <a
                            href={link.href}
                            {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                            className={COLUMN_LINK}
                          >
                            <span className="link-grow">{link.label}</span>
                            {link.newTab && <span className="sr-only">(nouvel onglet)</span>}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>

          <nav
            aria-label="Votre contrat KAYZEN"
            className="mt-8 flex flex-col gap-1 border-t border-white/10 pt-4 md:flex-row md:items-center md:gap-6"
          >
            <p className="text-xs font-semibold text-white">Votre contrat KAYZEN</p>
            <ul className="flex flex-wrap items-center gap-x-5">
              {CONTRACT_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>
                    <span className="link-grow">{link.label}</span>
                    <span className="sr-only"> (nouvel onglet)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-4 md:flex-row md:items-center md:justify-between">
            <p className="text-xs text-white/75">
              © {year} {COMPANY.legalName}
            </p>
            <ul className="flex flex-wrap items-center gap-x-5">
              {LEGAL_LINKS.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={LEGAL_LINK}>
                    <span className="link-grow">{link.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </InViewGroup>

        {/* Signature en filigrane, 14 vw comme sur www. Décor pur, écrit en CSS :
            le nom est déjà lu plus haut, et ce n'est pas un texte à contraster. */}
        <div aria-hidden="true" className="pointer-events-none select-none overflow-hidden">
          <p className="-mb-[3vw] text-center font-display text-[14vw] font-extrabold leading-[0.8] tracking-tighter text-white/[0.06] after:content-['DocuSûr']" />
        </div>
      </footer>
      <BackToTop />
    </>
  );
}
