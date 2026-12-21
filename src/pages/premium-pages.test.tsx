import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAN_LIMITS, PRICES } from "@/lib/premium/plans";

// Rendu statique des pages touchées par l'offre Premium, dans les deux états
// du drapeau. Le drapeau est lu au chargement de plusieurs modules : chaque
// cas les recharge après l'avoir posé (ou retiré).

const FORBIDDEN = /souverain|100 % français|hébergement vert|zéro stockage|HIPAA|signature électronique qualifiée/i;

type PageModule = { default: ComponentType };

async function render(load: () => Promise<PageModule>, enabled: boolean, path = "/"): Promise<string> {
  vi.resetModules();
  if (enabled) vi.stubEnv("VITE_PREMIUM_ENABLED", "true");
  const { default: Page } = await load();
  const html = renderToString(
    <MemoryRouter initialEntries={[path]}>
      <Page />
    </MemoryRouter>,
  );
  // Texte seul : sans balises ni commentaires de React, apostrophes décodées.
  return html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
}

beforeEach(() => {
  // Le rendu statique fait dire à React que `useLayoutEffect` (utilisé par
  // react-router) est sans effet côté serveur : avertissement sans objet ici.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("drapeau absent : pages inchangées", () => {
  it("la page Tarifs présente le gratuit et KAYZEN Perso (catalogue commun), sans l'ancien Premium", async () => {
    const text = await render(() => import("./TarifsPage"), false);
    expect(text).toContain("Gratuit au quotidien");
    expect(text).toContain("5 traitements par jour sans compte, 20 avec un compte gratuit");
    expect(text).toContain("KAYZEN Perso");
    expect(text).toContain("2,99 €/mois");
    expect(text).toContain("TVA non applicable, art. 293 B du CGI");
    expect(text).not.toMatch(/Premium|licence/);
  });

  it("les conditions restent des conditions d'utilisation, en sept articles", async () => {
    const text = await render(() => import("./CgvPage"), false);
    expect(text).toContain("Conditions générales d'utilisation");
    expect(text).toContain("13 novembre 2026");
    expect(text).toContain("KAYZEN Perso (2,99 € par mois");
    expect(text).toContain("conditions générales de vente des applications KAYZEN");
    expect(text).toContain("7. Droit applicable");
    expect(text).not.toMatch(/Premium|Stripe/);
  });

  it("la politique de confidentialité ne parle ni de paiement ni de licence", async () => {
    const text = await render(() => import("./PolitiqueConfidentialitePage"), false);
    expect(text).toContain("9. Sécurité technique");
    expect(text).toContain("13 novembre 2026");
    expect(text).not.toMatch(/Premium|Stripe|licence/i);
  });

  it("les questions fréquentes gardent leurs réponses d'origine", async () => {
    vi.resetModules();
    const { HOME_FAQ, PRICING_FAQ } = await import("@/components/docusur/sections/faq-content");
    const text = renderToString(<MemoryRouter>{HOME_FAQ[0].answer}{PRICING_FAQ[0].answer}</MemoryRouter>);
    expect(text).toContain("5 traitements par jour sans compte");
    expect(text).toContain("KAYZEN Perso");
    expect(PRICING_FAQ).toHaveLength(4);
  });
});

describe("drapeau activé", () => {
  it("la page Tarifs compare les deux offres avec les chiffres de plans.ts et les mentions obligatoires", async () => {
    const text = await render(() => import("./TarifsPremiumPage"), true, "/tarifs");
    expect(text).toContain(`${PRICES.yearly.amount} €`);
    expect(text).toContain(`${PRICES.yearly.perMonth} € par mois`);
    expect(text).toContain("Jusqu'à 50 Mo par fichier");
    expect(text).toContain(`${PLAN_LIMITS.free.maxFilesPerTask} fichiers par opération`);
    expect(text).toContain("Jusqu'à 300 Mo par fichier");
    expect(text).toContain("TVA non applicable, art. L. 233-3 du CIBS");
    expect(text).toMatch(/résiliable à tout moment depuis l' ?espace Premium/);
    expect(text).toContain("Passer à Premium");
    expect(text).toContain("délai de rétractation de 14 jours");
    expect(text).toContain("vos fichiers ne sont jamais envoyés");
    expect(text).toContain("elle n'est pas envoyée automatiquement par courriel");
    expect(text).toContain("Professionnel");
    expect(text).not.toMatch(FORBIDDEN);
  });

  it("les conditions ajoutent les articles de vente, renumérotés, sans médiateur inventé", async () => {
    const text = await render(() => import("./CgvPage"), true, "/cgv");
    expect(text).toContain("Conditions générales d'utilisation et de vente");
    expect(text).toContain("1. Objet");
    expect(text).toContain("5. Offre Premium : objet");
    expect(text).toContain("6. Prix");
    expect(text).toContain(PRICES.monthly.label);
    expect(text).toContain(PRICES.yearly.label);
    expect(text).toContain("TVA non applicable, art. L. 233-3 du CIBS");
    expect(text).toContain("7. Commande et paiement");
    expect(text).toContain("8. Durée et reconduction");
    expect(text).toContain("9. Résiliation");
    expect(text).toContain("à la fin de la période déjà payée");
    expect(text).toContain("10. Droit de rétractation");
    expect(text).toContain("quatorze jours");
    expect(text).toContain("14. Droit applicable");
    expect(text).not.toContain("Aucune offre payante");
    // MEDIATOR vaut `null` : aucun article « médiation » tant qu'il n'est pas renseigné.
    expect(text).not.toMatch(/médiat/i);
    expect(text).not.toMatch(FORBIDDEN);
  });

  it("la politique de confidentialité décrit le paiement, la licence et les appels /api", async () => {
    const text = await render(() => import("./PolitiqueConfidentialitePage"), true);
    expect(text).toContain("4. Abonnement Premium : paiement et licence");
    expect(text).toContain("10. Sécurité technique");
    expect(text).toContain("Stripe");
    expect(text).toContain("ne reçoit ni ne conserve votre numéro de carte");
    expect(text).toContain("Licence Premium :");
    expect(text).toContain("jamais un fichier, un nom de fichier ou le contenu d'un document");
    expect(text).not.toMatch(FORBIDDEN);
  });

  it("l'espace Premium s'affiche sans licence et rappelle que les fichiers restent locaux", async () => {
    const text = await render(() => import("./PremiumPage"), true, "/premium");
    expect(text).toContain("Espace Premium");
    expect(text).toContain("Vérification de la licence");
    expect(text).toContain("Activer sur cet appareil");
    expect(text).toContain("restent traités dans votre navigateur");
  });

  it("la page d'activation sans identifiant de session n'appelle rien et renvoie vers l'espace Premium", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const missing = await render(() => import("./PremiumActivationPage"), true, "/premium/activation");
    const invalid = await render(() => import("./PremiumActivationPage"), true, "/premium/activation?session_id=<script>");
    const pending = await render(() => import("./PremiumActivationPage"), true, "/premium/activation?session_id=cs_test_a1b2c3d4e5");
    expect(missing).toContain("Aucun paiement à activer");
    expect(invalid).toContain("Aucun paiement à activer");
    expect(pending).toContain("Activation de Premium");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("les questions fréquentes ne promettent plus « sans quota » ni « aucun paiement »", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_PREMIUM_ENABLED", "true");
    const { HOME_FAQ, PRICING_FAQ } = await import("@/components/docusur/sections/faq-content");
    const text = renderToString(
      <MemoryRouter>
        {HOME_FAQ.map((entry) => <div key={entry.question}>{entry.answer}</div>)}
        {PRICING_FAQ.map((entry) => <div key={entry.question}>{entry.answer}</div>)}
      </MemoryRouter>,
    );
    expect(HOME_FAQ).toHaveLength(10);
    expect(text).not.toMatch(/sans quota|Aucun quota|Aucun paiement/);
    expect(text).toContain(PRICES.monthly.label);
    expect(text).toContain("clé de licence");
    expect(text).not.toMatch(FORBIDDEN);
  });
});
