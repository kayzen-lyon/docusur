import { Link } from "react-router-dom";
import { COMPANY } from "@/lib/site";
import { LegalLayout, type LegalSection } from "@/components/docusur/ui/LegalLayout";
import { isPremiumEnabled } from "@/lib/premium/plans";
import { SALE_TITLE, SALE_UPDATED, withSaleSections } from "./legal/cgv-vente";

const P = "text-muted-foreground leading-relaxed text-[15px]";

/**
 * Conditions générales d'UTILISATION. La vente de l'offre KAYZEN Perso relève
 * des CGV communes des applications KAYZEN (www.kayzen-lyon.com/cgv-applications,
 * lot E du PRD monétisation, 21/12/2026) : l'article 2 y renvoie.
 * La route `/cgv` est conservée pour ne pas casser les liens existants.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "objet",
    title: "1. Objet",
    content: (
      <p className={P}>
        DocuSûr est une boîte à outils pour documents (PDF, images, formats bureautiques) éditée par {COMPANY.legalName}. Les présentes conditions encadrent son
        utilisation. L'identité complète de l'éditeur et de l'hébergeur figure dans les{" "}
        <Link to="/mentions-legales" className="text-primary underline">mentions légales</Link>.
      </p>
    ),
  },
  {
    id: "acces",
    title: "2. Accès au service",
    content: (
      <p className={P}>
        Le service est accessible gratuitement, sans création de compte, dans la limite de 5 traitements par jour
        (20 par jour avec un compte KAYZEN gratuit). L'offre payante KAYZEN Perso (2,99 € par mois, sans engagement)
        lève ces limites sur DocuSûr, Studio AI et KleanPix ; elle est régie par les{" "}
        <a href="https://www.kayzen-lyon.com/cgv-applications" className="text-primary underline">
          conditions générales de vente des applications KAYZEN
        </a>{" "}
        (rétractation :{" "}
        <a href="https://www.kayzen-lyon.com/applications/renoncer" className="text-primary underline">renoncer au contrat ici</a>
        ; résiliation :{" "}
        <a href="https://www.kayzen-lyon.com/applications/resilier" className="text-primary underline">résilier votre contrat</a>
        ). L'éditeur peut faire évoluer, suspendre ou interrompre tout ou partie des outils.
      </p>
    ),
  },
  {
    id: "fonctionnement-local",
    title: "3. Fonctionnement local",
    content: (
      <p className={P}>
        Les fichiers que vous traitez sont lus et transformés dans votre navigateur. Ils ne sont pas téléversés
        vers un serveur et ne servent à entraîner aucun modèle. Seuls quelques réglages et l'historique des noms de
        fichiers traités (conservé une heure) sont enregistrés dans votre navigateur, comme le détaille la{" "}
        <Link to="/politique-de-confidentialite" className="text-primary underline">
          politique de confidentialité
        </Link>.
      </p>
    ),
  },
  {
    id: "usage-et-limites",
    title: "4. Usage et limites des outils",
    content: (
      <p className={P}>
        Vous restez responsable des documents que vous traitez et de l'usage du résultat. Conservez toujours votre
        fichier d'origine et vérifiez le fichier obtenu. L'outil « Mention de signature » appose un texte visible
        et ne constitue pas une signature électronique au sens du règlement eIDAS. La compression en mode image
        convertit le texte des pages en image.
      </p>
    ),
  },
  {
    id: "propriete-intellectuelle",
    title: "5. Propriété intellectuelle",
    content: (
      <p className={P}>
        La marque DocuSûr, le logo et les éléments propres au site appartiennent à {COMPANY.name}. Les
        bibliothèques open source intégrées restent soumises à leurs licences, consultables sur la page{" "}
        <Link to="/licences" className="text-primary underline">Licences open source</Link>.
      </p>
    ),
  },
  {
    id: "donnees-personnelles",
    title: "6. Données personnelles",
    content: (
      <p className={P}>
        Conformément au RGPD, vous disposez de droits d'accès, de rectification et d'effacement. Pour les exercer :{" "}
        <a href={`mailto:${COMPANY.email}`} className="text-primary underline">{COMPANY.email}</a>.
      </p>
    ),
  },
  {
    id: "droit-applicable",
    title: "7. Droit applicable",
    content: (
      <p className={P}>
        Les présentes conditions sont régies par le droit français. Sous réserve des règles protectrices
        applicables aux consommateurs, tout litige relève des tribunaux de Lyon.
      </p>
    ),
  },
];

// Offre Premium ouverte : les articles de vente s'ajoutent et la page devient
// « conditions générales d'utilisation et de vente ». Drapeau absent : la page
// reste exactement celle ci-dessus.
const CgvPage = () =>
  isPremiumEnabled() ? (
    <LegalLayout title={SALE_TITLE} updated={SALE_UPDATED} sections={withSaleSections(SECTIONS)} />
  ) : (
    <LegalLayout title="Conditions générales d'utilisation" updated="13 novembre 2026" sections={SECTIONS} />
  );

export default CgvPage;
