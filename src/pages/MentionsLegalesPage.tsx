import { COMPANY, HOST, REGISTRAR, SITE_URL } from "@/lib/site";
import { LegalLayout, type LegalSection } from "@/components/docusur/ui/LegalLayout";

const BOX = "card-surface p-6 text-muted-foreground leading-relaxed text-[15px] space-y-1";
const P = "text-muted-foreground leading-relaxed text-[15px]";

/**
 * Mentions obligatoires (LCEN art. 6-III). Les valeurs viennent de
 * src/lib/site.ts, alignées sur celles du site kayzen-lyon.com.
 * Le directeur de la publication doit être une personne physique nommée.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "editeur",
    title: "1. Éditeur du site",
    content: (
      <div className={BOX}>
        <p>Le site {SITE_URL.replace("https://", "")} est édité par :</p>
        <p className="font-bold text-navy">{COMPANY.director}, entrepreneur individuel</p>
        <p className="mb-2">exerçant sous le nom commercial {COMPANY.name}</p>
        <p>Forme juridique : {COMPANY.legalForm}</p>
        <p>Siège social : {COMPANY.registeredOffice}</p>
        <p>
          SIREN : {COMPANY.siren} | SIRET : {COMPANY.siret} | Code APE : {COMPANY.ape}
        </p>
        <p>TVA non applicable, art. 293 B du CGI (franchise en base)</p>
        <p>
          Téléphone : <a href={COMPANY.phoneHref} className="text-primary underline">{COMPANY.phoneDisplay}</a>
        </p>
        <p>
          Courriel : <a href={`mailto:${COMPANY.email}`} className="text-primary underline">{COMPANY.email}</a>
        </p>
        <p className="pt-2">Directeur de la publication : {COMPANY.director}</p>
      </div>
    ),
  },
  {
    id: "hebergeur",
    title: "2. Hébergeur",
    content: (
      <div className={BOX}>
        <p>Hébergement du site :</p>
        <p className="font-bold text-navy">{HOST.name}</p>
        <p>{HOST.address}</p>
        <p className="mb-3">Site web : {HOST.website.replace("https://", "")}</p>
        <p>Nom de domaine et DNS :</p>
        <p className="font-bold text-navy">{REGISTRAR.name}</p>
        <p>{REGISTRAR.address}</p>
        <p>Téléphone : {REGISTRAR.phone}</p>
        <p className="mb-3">Site web : {REGISTRAR.website.replace("https://", "")}</p>
        <p>Les fichiers que vous traitez ne sont pas transmis à l'hébergeur : ils restent dans votre navigateur.</p>
      </div>
    ),
  },
  {
    id: "propriete-intellectuelle",
    title: "3. Propriété intellectuelle",
    content: (
      <p className={P}>
        Les textes, graphismes, logo et code propres au site DocuSûr sont la propriété de {COMPANY.name}. Toute
        reproduction ou exploitation non autorisée est interdite et constitue une contrefaçon au sens des articles
        L.335-2 et suivants du Code de la propriété intellectuelle. Les bibliothèques open source utilisées restent
        soumises à leurs licences respectives, listées sur la page « Licences open source ».
      </p>
    ),
  },
  {
    id: "responsabilite",
    title: "4. Limitation de responsabilité",
    content: (
      <p className={P}>
        {COMPANY.name} s'efforce de fournir des informations et des outils aussi fiables que possible, sans pouvoir
        garantir l'absence d'erreur. L'utilisation des outils DocuSûr se fait sous la responsabilité de
        l'utilisateur, à qui il appartient de vérifier le résultat obtenu et de conserver ses fichiers d'origine.
      </p>
    ),
  },
  {
    id: "droit-applicable",
    title: "5. Droit applicable",
    content: (
      <p className={P}>
        Le présent site et ses conditions d'utilisation sont régis par le droit français. Sous réserve des règles
        protectrices applicables aux consommateurs, tout litige relève des tribunaux de Lyon.
      </p>
    ),
  },
];

const MentionsLegalesPage = () => (
  <LegalLayout title="Mentions légales" updated="13 novembre 2026" sections={SECTIONS} />
);

export default MentionsLegalesPage;
