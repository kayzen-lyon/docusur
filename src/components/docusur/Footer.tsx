import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { COMPANY, HOST } from "@/lib/site";

const FOOTER_LINK = "text-white/75 hover:text-white transition-colors";
const BADGE_LABEL = "text-[10px] uppercase tracking-[0.12em] font-display font-bold text-gold-bright mb-1";

export function Footer() {
  return (
    <footer className="band-navy py-16">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-4 gap-10 mb-14">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-2.5 mb-5">
              <span className="w-10 h-10 bg-white/10 border border-white/15 rounded-xl flex items-center justify-center">
                <ShieldCheck className="text-gold-bright w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-extrabold tracking-tight text-white">DocuSûr</span>
            </div>
            <p className="text-sm leading-relaxed max-w-sm mb-6 text-white/75">
              Vos fichiers ne quittent pas votre appareil.<br />
              Une boîte à outils pour PDF, images et documents Office, conçue à Lyon par {COMPANY.name}.
            </p>
            <div className="flex items-center gap-5">
              <div className="flex flex-col">
                <span className={BADGE_LABEL}>Traitement</span>
                <span className="text-xs font-bold text-white">100 % local</span>
              </div>
              <div className="w-px h-8 bg-white/15" />
              <div className="flex flex-col">
                <span className={BADGE_LABEL}>Inscription</span>
                <span className="text-xs font-bold text-white">Aucune</span>
              </div>
              <div className="w-px h-8 bg-white/15" />
              <div className="flex flex-col">
                <span className={BADGE_LABEL}>Conçu à</span>
                <span className="text-xs font-bold text-white">Lyon</span>
              </div>
            </div>
          </div>

          <nav aria-label="Navigation du pied de page">
            <h2 className="font-display font-bold mb-5 uppercase tracking-[0.12em] text-xs text-white">Navigation</h2>
            <ul className="space-y-3 text-sm">
              <li><Link to="/outils" className={FOOTER_LINK}>Tous les outils</Link></li>
              <li><Link to="/securite" className={FOOTER_LINK}>Sécurité</Link></li>
              <li><Link to="/a-propos" className={FOOTER_LINK}>À propos</Link></li>
            </ul>
          </nav>

          <nav aria-label="Informations légales">
            <h2 className="font-display font-bold mb-5 uppercase tracking-[0.12em] text-xs text-white">Légal</h2>
            <ul className="space-y-3 text-sm">
              <li><Link to="/mentions-legales" className={FOOTER_LINK}>Mentions Légales</Link></li>
              <li><Link to="/cgv" className={FOOTER_LINK}>CGU</Link></li>
              <li><Link to="/politique-de-confidentialite" className={FOOTER_LINK}>Politique de Confidentialité</Link></li>
              <li><Link to="/licences" className={FOOTER_LINK}>Licences open source</Link></li>
            </ul>
          </nav>
        </div>

        <div className="pt-10 border-t border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="text-xs leading-relaxed text-white/75 max-w-2xl">
            <p className="mb-1">
              <span className="font-bold text-white">Éditeur :</span> {COMPANY.legalName}, {COMPANY.registeredOffice}.
              <span className="mx-2">|</span> SIRET : {COMPANY.siret}
            </p>
            <p>
              <span className="font-bold text-white">Hébergement :</span> {HOST.name}, {HOST.address}.
            </p>
          </div>
          <p className="text-[11px] uppercase tracking-[0.12em] font-display font-bold text-white/75">
            © 2026 DocuSûr. Conçu à Lyon.
          </p>
        </div>
      </div>
    </footer>
  );
}
