import { COMPANY, HOST, REGISTRAR, SITE_URL } from "@/lib/site";

const H2 = "text-xl mb-4 border-b border-border pb-2";
const BOX = "card-surface p-6 text-muted-foreground leading-relaxed text-sm space-y-1";
const P = "text-muted-foreground leading-relaxed text-sm";

/**
 * Mentions obligatoires (LCEN art. 6-III). Les valeurs viennent de
 * src/lib/site.ts, alignées sur celles du site kayzen-lyon.com.
 * Le directeur de la publication doit être une personne physique nommée.
 */
const MentionsLegalesPage = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-14 md:py-20">
      <h1 className="text-3xl md:text-4xl mb-3">Mentions légales</h1>
      <p className="text-muted-foreground text-sm mb-10">Dernière mise à jour : 13 novembre 2026.</p>

      <div className="space-y-10">
        <section>
          <h2 className={H2}>1. Éditeur du site</h2>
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
        </section>

        <section>
          <h2 className={H2}>2. Hébergeur</h2>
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
        </section>

        <section>
          <h2 className={H2}>3. Propriété intellectuelle</h2>
          <p className={P}>
            Les textes, graphismes, logo et code propres au site DocuSûr sont la propriété de {COMPANY.name}. Toute
            reproduction ou exploitation non autorisée est interdite et constitue une contrefaçon au sens des articles
            L.335-2 et suivants du Code de la propriété intellectuelle. Les bibliothèques open source utilisées restent
            soumises à leurs licences respectives, listées sur la page « Licences open source ».
          </p>
        </section>

        <section>
          <h2 className={H2}>4. Limitation de responsabilité</h2>
          <p className={P}>
            {COMPANY.name} s'efforce de fournir des informations et des outils aussi fiables que possible, sans pouvoir
            garantir l'absence d'erreur. L'utilisation des outils DocuSûr se fait sous la responsabilité de
            l'utilisateur, à qui il appartient de vérifier le résultat obtenu et de conserver ses fichiers d'origine.
          </p>
        </section>

        <section>
          <h2 className={H2}>5. Droit applicable</h2>
          <p className={P}>
            Le présent site et ses conditions d'utilisation sont régis par le droit français. Sous réserve des règles
            protectrices applicables aux consommateurs, tout litige relève des tribunaux de Lyon.
          </p>
        </section>
      </div>
    </div>
  );
};

export default MentionsLegalesPage;
