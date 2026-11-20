/* Pied de page : il s'ouvre sur le contact en très grand et se termine par le
   nom de la marque en filigrane. Entre les deux, le vrai pied de page du
   site, inchangé. Les deux phrases du bloc de contact sont celles de la
   section « Questions fréquentes » de l'accueil. */
import { COMPANY, CONTACT_MAILTO } from "@/lib/site";
import { Footer } from "@/components/docusur/Footer";

export function PiedDePage() {
  return (
    <div className="ap-foot">
      <div className="ap-foot-contact">
        <div className="ap-wrap">
          <p className="ap-foot-eyebrow">Une autre question ?</p>
          <a href={CONTACT_MAILTO} className="ap-foot-mail">
            {COMPANY.email}
          </a>
          <p className="ap-foot-lead">Écrivez-nous : nous répondons précisément sur le fonctionnement des outils.</p>
        </div>
      </div>
      <Footer />
      {/* Signature décorative : le nom est déjà lu dans le pied de page. */}
      <div className="ap-foot-mark" aria-hidden="true">
        <p>DocuSûr</p>
      </div>
    </div>
  );
}
