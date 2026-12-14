import { Link } from "react-router-dom";
import { ArrowUpRight, MapPin } from "lucide-react";
import { ShareButtons } from "./ShareButtons";
import { tools } from "@/constants/tools";
import { COMPANY, CONTACT_MAILTO, HOST } from "@/lib/site";
import { isPremiumEnabled } from "@/lib/premium/plans";
import { ThemeSwitch } from "./ThemeToggle";
import { POPULAR_TOOLS, TOOL_CATEGORIES } from "./sections/categories";
import { BackToTop } from "./ui/BackToTop";
import { BrandEmblem } from "./ui/BrandEmblem";

const FOOTER_LINK =
  "inline-flex min-h-11 items-center text-white/75 transition-colors hover:text-white md:min-h-0 md:py-1.5";
const COLUMN_TITLE = "mb-3 font-display text-xs font-bold uppercase tracking-[0.12em] text-white md:mb-4";
const BADGE_LABEL = "text-[10px] uppercase tracking-[0.12em] font-display font-bold text-gold-bright mb-1";

// Offre Premium ouverte : lien vers l'espace Premium et intitulé « CGU et CGV ».
const PREMIUM_ENABLED = isPremiumEnabled();

const FACTS = [
  { label: "Traitement", value: "100 % local" },
  { label: "Inscription", value: "Aucune" },
  { label: "Conçu à", value: COMPANY.city },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <>
      <footer className="site-footer band-navy overflow-hidden">
        {/* Ouverture : le contact en très grand, avant le plan du site. */}
        <div className="border-b border-white/10 py-14 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <p className="mb-4 font-display text-xs font-bold uppercase tracking-[0.12em] text-gold-bright">Une autre question ?</p>
            <a
              href={CONTACT_MAILTO}
              className="block break-words font-display text-[clamp(1.5rem,5.6vw,4.75rem)] font-extrabold leading-none tracking-tight text-white transition-colors hover:text-gold-bright motion-reduce:transition-none"
            >
              {COMPANY.email}
            </a>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75">
              Écrivez-nous : nous répondons précisément sur le fonctionnement des outils.
            </p>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-6 pt-14 pb-10 md:pt-20">
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] lg:gap-8 mb-12">
            <div className="md:col-span-2 lg:col-span-1">
              <Link to="/" className="mb-5 inline-flex items-center gap-2.5 rounded-xl" aria-label="DocuSûr — accueil">
                <span className="w-10 h-10 bg-white rounded-xl flex items-center justify-center">
                  <BrandEmblem size={30} />
                </span>
                <span className="font-display text-xl font-extrabold tracking-tight text-white">DocuSûr</span>
              </Link>
              <p className="text-sm leading-relaxed max-w-sm mb-6 text-white/75">
                Vos fichiers ne quittent pas votre appareil.
                <br />
                Une boîte à outils pour PDF, images et documents Office, conçue à {COMPANY.city} par {COMPANY.name}.
              </p>
              <dl className="mb-7 flex items-center gap-5">
                {FACTS.map((fact, index) => (
                  <div key={fact.label} className={`flex flex-col ${index > 0 ? "border-l border-white/15 pl-5" : ""}`}>
                    <dt className={BADGE_LABEL}>{fact.label}</dt>
                    <dd className="text-xs font-bold text-white">{fact.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mb-7">
                <ShareButtons onDark />
              </div>
              <a
                href={COMPANY.website}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 font-display text-sm font-bold text-white transition-colors hover:bg-white/15"
              >
                Un produit {COMPANY.name}
                <ArrowUpRight
                  className="h-4 w-4 text-gold-bright transition-transform duration-300 ease-apple group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
                <span className="sr-only">(ouvre le site de l'agence dans un nouvel onglet)</span>
              </a>
            </div>

            <div>
              <h2 className={COLUMN_TITLE}>Familles d'outils</h2>
              <ul className="text-sm">
                {TOOL_CATEGORIES.map((category) => (
                  <li key={category.name} className="flex items-center justify-between gap-3 py-1.5 text-white/75">
                    <span>{category.name}</span>
                    <span className="font-display text-xs font-bold text-gold-bright">{category.tools.length}</span>
                  </li>
                ))}
                <li>
                  <Link to="/outils" className={`${FOOTER_LINK} font-semibold !text-white underline underline-offset-4`}>
                    Les {tools.length} outils
                  </Link>
                </li>
              </ul>
            </div>

            <nav aria-label="Outils populaires">
              <h2 className={COLUMN_TITLE}>Outils populaires</h2>
              <ul className="text-sm">
                {POPULAR_TOOLS.map((tool) => (
                  <li key={tool.id}>
                    <Link to={`/outils/${tool.id}`} className={FOOTER_LINK}>
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Navigation du pied de page">
              <h2 className={COLUMN_TITLE}>DocuSûr</h2>
              <ul className="text-sm">
                <li><Link to="/outils" className={FOOTER_LINK}>Tous les outils</Link></li>
                <li><Link to="/installer" className={FOOTER_LINK}>Installer l'application</Link></li>
                <li><Link to="/tarifs" className={FOOTER_LINK}>Tarifs</Link></li>
                {PREMIUM_ENABLED && <li><Link to="/premium" className={FOOTER_LINK}>Espace Premium</Link></li>}
                <li><Link to="/securite" className={FOOTER_LINK}>Sécurité</Link></li>
                <li><Link to="/a-propos" className={FOOTER_LINK}>À propos</Link></li>
                <li><a href={`mailto:${COMPANY.email}`} className={FOOTER_LINK}>Nous écrire</a></li>
              </ul>
            </nav>

            <nav aria-label="Informations légales">
              <h2 className={COLUMN_TITLE}>Légal</h2>
              <ul className="text-sm">
                <li><Link to="/mentions-legales" className={FOOTER_LINK}>Mentions légales</Link></li>
                <li><Link to="/cgv" className={FOOTER_LINK}>{PREMIUM_ENABLED ? "CGU et CGV" : "CGU"}</Link></li>
                <li><Link to="/politique-de-confidentialite" className={FOOTER_LINK}>Politique de confidentialité</Link></li>
                <li><Link to="/licences" className={FOOTER_LINK}>Licences open source</Link></li>
                <li><a href={COMPANY.sourceCode} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>Code source</a></li>
              </ul>
            </nav>
          </div>

          <div className="flex flex-col gap-6 border-t border-white/10 pt-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="text-xs leading-relaxed text-white/75 max-w-2xl">
              <p className="mb-1">
                <span className="font-bold text-white">Éditeur :</span> {COMPANY.legalName}, {COMPANY.registeredOffice}.
                <span className="mx-2" aria-hidden="true">|</span> SIRET : {COMPANY.siret}
              </p>
              <p>
                <span className="font-bold text-white">Hébergement :</span> {HOST.name}, {HOST.address}.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <ThemeSwitch onDark />
              <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] font-display font-bold text-white/75">
                <MapPin className="h-3.5 w-3.5 text-gold-bright" aria-hidden="true" />© {year} DocuSûr. Conçu à {COMPANY.city}.
              </p>
            </div>
          </div>
        </div>

        {/* Signature en filigrane. Décor pur, donc écrit en CSS : le nom est déjà
            lu plus haut, et ce n'est pas un texte à lire ni à contraster. */}
        <div
          aria-hidden="true"
          className="pointer-events-none -mb-[4vw] select-none whitespace-nowrap text-center font-display text-[22vw] font-extrabold leading-[0.8] tracking-tighter text-white/[0.06] after:content-['DocuSûr']"
        />
      </footer>
      <BackToTop />
    </>
  );
}
