import { COMPANY, HOST } from "@/lib/site";

const H2 = "text-xl mb-4 border-b border-border pb-2";
const P = "text-muted-foreground leading-relaxed text-sm";
const STRONG = "text-foreground";

const PolitiqueConfidentialitePage = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-14 md:py-20">
      <h1 className="text-3xl md:text-4xl mb-3">Politique de confidentialité</h1>
      <p className="text-muted-foreground text-sm mb-10 leading-relaxed">
        Dernière mise à jour : 13 novembre 2026. Cette politique décrit comment {COMPANY.legalName}, éditeur de
        DocuSûr, traite vos données personnelles conformément au RGPD (Règlement UE 2016/679).
      </p>

      <div className="space-y-10">
        <section>
          <h2 className={H2}>1. Responsable du traitement</h2>
          <div className="card-surface p-6 text-muted-foreground leading-relaxed text-sm space-y-1">
            <p className="font-bold text-navy mb-2">
              {COMPANY.name} — {COMPANY.legalForm}
            </p>
            <p>{COMPANY.registeredOffice}</p>
            <p>SIRET : {COMPANY.siret}</p>
            <p>
              Contact : <a href={`mailto:${COMPANY.email}`} className="text-primary underline">{COMPANY.email}</a>
            </p>
          </div>
        </section>

        <section>
          <h2 className={H2}>2. Vos fichiers</h2>
          <p className={P}>
            Les documents que vous traitez sont lus et transformés{" "}
            <strong className={STRONG}>dans la mémoire de votre navigateur</strong>. Ils ne sont ni téléversés, ni
            stockés, ni transmis à un serveur. Nous n'y avons donc aucun accès.
          </p>
        </section>

        <section>
          <h2 className={H2}>3. Ce qui est enregistré dans votre navigateur</h2>
          <p className={`${P} mb-4`}>
            DocuSûr n'utilise aucun cookie publicitaire ni outil de mesure d'audience tiers. Les seules informations
            enregistrées le sont sur votre appareil :
          </p>
          <ul className="list-disc pl-5 text-muted-foreground text-sm space-y-2">
            <li>
              <strong className={STRONG}>Préférences :</strong> thème clair ou sombre et choix fait dans le bandeau
              d'information (stockage local du navigateur).
            </li>
            <li>
              <strong className={STRONG}>Historique récent :</strong> le nom, la taille et l'outil utilisé pour chaque
              fichier traité, afin d'afficher la liste « Historique récent ». Jamais le contenu du fichier. Ces
              entrées sont effacées au bout d'une heure et à tout moment par le bouton « Effacer l'historique ».
            </li>
            <li>
              <strong className={STRONG}>Cache de l'application :</strong> les fichiers du site et les moteurs de
              traitement, pour le fonctionnement hors ligne.
            </li>
          </ul>
        </section>

        <section>
          <h2 className={H2}>4. Base légale</h2>
          <p className={P}>
            Ces enregistrements sont strictement nécessaires au service que vous demandez : ils sont à ce titre
            dispensés de consentement (article 82 de la loi Informatique et Libertés). Ils ne quittent pas votre
            appareil.
          </p>
        </section>

        <section>
          <h2 className={H2}>5. Durée de conservation</h2>
          <p className={P}>
            L'historique récent est conservé une heure. Les préférences et le cache persistent jusqu'à leur suppression
            depuis les réglages de votre navigateur. Aucune donnée relative à vos fichiers n'est conservée côté
            serveur.
          </p>
        </section>

        <section>
          <h2 className={H2}>6. Hébergement et transferts</h2>
          <p className={P}>
            Les fichiers que vous traitez ne font l'objet d'aucun transfert. Le site lui-même est servi par {HOST.name},
            dont l'infrastructure se situe aux États-Unis : les seules données techniques de connexion (adresse IP,
            journaux de service) y sont traitées, encadrées par les clauses contractuelles types de la Commission
            européenne.
          </p>
        </section>

        <section>
          <h2 className={H2}>7. Vos droits</h2>
          <p className={`${P} mb-4`}>Conformément aux articles 15 à 22 du RGPD, vous disposez des droits suivants :</p>
          <ul className="list-disc pl-5 text-muted-foreground text-sm space-y-2">
            <li>Droit d'accès à vos données personnelles</li>
            <li>Droit de rectification</li>
            <li>Droit à l'effacement</li>
            <li>Droit à la limitation du traitement</li>
            <li>Droit à la portabilité des données</li>
            <li>Droit d'opposition</li>
          </ul>
          <p className={`${P} mt-4`}>
            Pour exercer ces droits :{" "}
            <a href={`mailto:${COMPANY.email}`} className="font-bold text-primary underline">{COMPANY.email}</a>
          </p>
        </section>

        <section>
          <h2 className={H2}>8. Réclamation</h2>
          <p className={P}>
            Si vous estimez que le traitement de vos données constitue une violation du RGPD, vous pouvez introduire
            une réclamation auprès de la <strong className={STRONG}>CNIL</strong> (Commission Nationale de
            l'Informatique et des Libertés) —{" "}
            <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-primary underline">
              www.cnil.fr
            </a>.
          </p>
        </section>

        <section>
          <h2 className={H2}>9. Sécurité technique</h2>
          <p className={P}>
            Les traitements s'exécutent en WebAssembly dans votre navigateur. L'outil « Protéger » chiffre les PDF en
            AES-256 sur votre appareil. Le site est servi exclusivement en HTTPS, avec une politique de sécurité du
            contenu qui interdit le chargement de scripts tiers.
          </p>
        </section>
      </div>
    </div>
  );
};

export default PolitiqueConfidentialitePage;
