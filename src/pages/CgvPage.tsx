import { Link } from "react-router-dom";
import { COMPANY } from "@/lib/site";

const H2 = "text-xl mb-4 border-b border-border pb-2";
const P = "text-muted-foreground leading-relaxed text-sm";

/**
 * Conditions générales d'UTILISATION. La page s'intitulait « Mentions légales
 * & CGV » et décrivait une offre payante qui n'existe pas : aucune vente
 * n'ayant lieu sur le site, il n'y a pas de conditions de vente à publier.
 * La route `/cgv` est conservée pour ne pas casser les liens existants.
 */
const CgvPage = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-14 md:py-20">
      <h1 className="text-3xl md:text-4xl mb-3">Conditions générales d'utilisation</h1>
      <p className="text-muted-foreground text-sm mb-10">Dernière mise à jour : 13 novembre 2026.</p>

      <div className="space-y-10">
        <section>
          <h2 className={H2}>1. Objet</h2>
          <p className={P}>
            DocuSûr est une boîte à outils pour documents (PDF, images, formats bureautiques) éditée par {COMPANY.legalName}. Les présentes conditions encadrent son
            utilisation. L'identité complète de l'éditeur et de l'hébergeur figure dans les{" "}
            <Link to="/mentions-legales" className="text-primary underline">mentions légales</Link>.
          </p>
        </section>

        <section>
          <h2 className={H2}>2. Accès au service</h2>
          <p className={P}>
            Le service est accessible gratuitement, sans création de compte. Aucune offre payante n'est commercialisée
            sur ce site à ce jour. L'éditeur peut faire évoluer, suspendre ou interrompre tout ou partie des outils.
          </p>
        </section>

        <section>
          <h2 className={H2}>3. Fonctionnement local</h2>
          <p className={P}>
            Les fichiers que vous traitez sont lus et transformés dans votre navigateur. Ils ne sont pas téléversés
            vers un serveur et ne servent à entraîner aucun modèle. Seuls quelques réglages et l'historique des noms de
            fichiers traités (conservé une heure) sont enregistrés dans votre navigateur, comme le détaille la{" "}
            <Link to="/politique-de-confidentialite" className="text-primary underline">
              politique de confidentialité
            </Link>.
          </p>
        </section>

        <section>
          <h2 className={H2}>4. Usage et limites des outils</h2>
          <p className={P}>
            Vous restez responsable des documents que vous traitez et de l'usage du résultat. Conservez toujours votre
            fichier d'origine et vérifiez le fichier obtenu. L'outil « Mention de signature » appose un texte visible
            et ne constitue pas une signature électronique au sens du règlement eIDAS. La compression en mode image
            convertit le texte des pages en image.
          </p>
        </section>

        <section>
          <h2 className={H2}>5. Propriété intellectuelle</h2>
          <p className={P}>
            La marque DocuSûr, le logo et les éléments propres au site appartiennent à {COMPANY.name}. Les
            bibliothèques open source intégrées restent soumises à leurs licences, consultables sur la page{" "}
            <Link to="/licences" className="text-primary underline">Licences open source</Link>.
          </p>
        </section>

        <section>
          <h2 className={H2}>6. Données personnelles</h2>
          <p className={P}>
            Conformément au RGPD, vous disposez de droits d'accès, de rectification et d'effacement. Pour les exercer :{" "}
            <a href={`mailto:${COMPANY.email}`} className="text-primary underline">{COMPANY.email}</a>.
          </p>
        </section>

        <section>
          <h2 className={H2}>7. Droit applicable</h2>
          <p className={P}>
            Les présentes conditions sont régies par le droit français. Sous réserve des règles protectrices
            applicables aux consommateurs, tout litige relève des tribunaux de Lyon.
          </p>
        </section>
      </div>
    </div>
  );
};

export default CgvPage;
