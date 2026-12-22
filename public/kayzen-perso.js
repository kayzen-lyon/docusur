/* KAYZEN Perso — quotas et offre commune de Studio AI, KleanPix et DocuSûr.
 *
 * Gratuit : 5 traitements par jour sans compte, 20 par jour avec un compte KAYZEN gratuit,
 * fichier à fichier. KAYZEN Perso (2,99 €/mois, offre « kayzen_perso ») : sans quota, par lot.
 *
 * Les comptes, quotas et paiements sont tenus par compte.kayzen-lyon.com (contrat du PRD :
 * GET /api/moi, POST /api/essai {site, action}, POST /api/paiement {offre, retour}).
 * Si ce service ne répond pas, le site marche exactement comme avant : rien n'est bloqué.
 *
 * Les outils tournent dans le navigateur : le quota est indicatif. Il est compté côté compte
 * (par compte, ou par empreinte du jour sans compte), mais aucun serveur ne peut empêcher un
 * visiteur décidé de le contourner. C'est voulu : le traitement ne coûte rien à KAYZEN.
 *
 * Mesure Sillage (objectifs) : essai, quota_atteint, paiement_ouvert. L'achat n'est pas mesuré ici :
 * kayzen-compte.js le mesure déjà au retour de Stripe (?kz_paiement=ok), une seule fois.
 *
 * Utilisation : await KayzenPerso.essai("nettoyer")       → true si le traitement peut partir
 *               await KayzenPerso.essaiLot("nettoyer", 4) → nombre de fichiers autorisés (0 à 4)
 *               await KayzenPerso.essai("nettoyer", 4)    → lot de 4 fichiers
 */
(function () {
  "use strict";
  var API = "https://compte.kayzen-lyon.com";
  var OFFRE = "kayzen_perso";
  var PRIX = 2.99;
  var SITE = location.hostname;
  var DELAI = 3500;
  var w = window, d = document;

  function mesure(nom) {
    try {
      if (w.sillage) w.sillage.objectif(nom);
    } catch (e) { /* la mesure ne bloque jamais */ }
  }

  // Retour de Stripe (?kz_paiement=ok&kz_offre=kayzen_perso). kayzen-compte.js, chargé avant,
  // mesure l'achat puis retire ces paramètres : on relit l'adresse d'arrivée de la page.
  var retourPaiement = (function () {
    try {
      var nav = w.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      var q = new URL((nav && nav.name) || location.href).searchParams;
      return q.get("kz_paiement") === "ok" && q.get("kz_offre") === OFFRE;
    } catch (e) { return false; }
  })();

  function appel(chemin, corps) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var minuterie = setTimeout(function () { if (ctrl) ctrl.abort(); }, DELAI);
    var options = { credentials: "include", signal: ctrl ? ctrl.signal : undefined, headers: { accept: "application/json" } };
    if (corps) { options.method = "POST"; options.headers["content-type"] = "application/json"; options.body = JSON.stringify(corps); }
    return fetch(API + chemin, options).then(function (r) {
      clearTimeout(minuterie);
      return r.json().catch(function () { return {}; }).then(function (j) { return { statut: r.status, corps: j || {} }; });
    }, function () { clearTimeout(minuterie); return null; });
  }

  /* ── État du compte ─────────────────────────────────────────────────── */
  var etatEnCours = null;
  function idOffre(o) { return typeof o === "string" ? o : o && (o.offre || o.id || o.identifiant || o.code); }
  function lireEtat(forcer) {
    if (etatEnCours && !forcer) return etatEnCours;
    etatEnCours = appel("/api/moi").then(function (r) {
      if (!r || r.statut >= 500) return null; // service indisponible
      var c = r.corps;
      var offres = (c.offres || c.droits || (c.compte && c.compte.offres) || []).map(idOffre);
      var connecte = !!(c.connecte || c.connected || c.compte || c.email);
      return { connecte: connecte, abonne: offres.indexOf(OFFRE) >= 0 || offres.indexOf("kayzen_pro") >= 0 };
    });
    return etatEnCours;
  }

  /* ── Fenêtre et bandeau ─────────────────────────────────────────────── */
  function element(tag, classe, texte) {
    var e = d.createElement(tag);
    if (classe) e.className = classe;
    if (texte) e.textContent = texte;
    return e;
  }
  function prixTexte() { return PRIX.toFixed(2).replace(".", ",") + " €/mois"; }

  var bandeau = null, minuterieBandeau = 0;
  function annoncer(texte) {
    if (!bandeau) {
      bandeau = element("div", "kzp-bandeau");
      bandeau.setAttribute("role", "status");
      bandeau.setAttribute("aria-live", "polite");
      d.body.appendChild(bandeau);
    }
    bandeau.textContent = texte;
    bandeau.hidden = false;
    clearTimeout(minuterieBandeau);
    minuterieBandeau = setTimeout(function () { bandeau.hidden = true; }, 7000);
  }

  function payer(bouton) {
    mesure("paiement_ouvert");
    bouton.disabled = true;
    bouton.textContent = "Ouverture du paiement…";
    var viaScript = w.KayzenCompte && typeof w.KayzenCompte.payer === "function";
    var p = viaScript
      ? Promise.resolve(w.KayzenCompte.payer(OFFRE, location.href)).then(function () { return null; })
      : appel("/api/paiement", { offre: OFFRE, retour: location.href });
    p.then(function (r) {
      var url = r && r.corps && (r.corps.url || r.corps.adresse);
      if (url && /^https:\/\//.test(url)) { location.href = url; return; }
      if (viaScript) return;
      // Pas de session de paiement (visiteur non connecté, API indisponible) : page de
      // paiement du compte KAYZEN, qui fait d'abord se connecter puis ouvre Stripe.
      location.href = API + "/payer?offre=" + encodeURIComponent(OFFRE) + "&periode=mois&retour=" + encodeURIComponent(location.href);
    }, function () {
      location.href = API + "/payer?offre=" + encodeURIComponent(OFFRE) + "&periode=mois&retour=" + encodeURIComponent(location.href);
    });
  }

  var fenetre = null;
  function proposer(raison, connecte) {
    if (fenetre) fenetre.remove();
    fenetre = element("dialog", "kzp-fenetre");
    fenetre.setAttribute("aria-labelledby", "kzp-titre");
    var titre = element("h2", "kzp-titre", raison === "lot" ? "Traiter tout le lot d'un coup" : "Vos traitements gratuits du jour sont utilisés");
    titre.id = "kzp-titre";
    fenetre.appendChild(titre);
    fenetre.appendChild(element("p", "kzp-texte", connecte
      ? "Votre compte gratuit compte 20 traitements par jour, fichier à fichier. Le compteur repart à zéro demain."
      : "Sans compte, 5 traitements par jour. Créez un compte KAYZEN gratuit pour en avoir 20, sur Studio AI, KleanPix et DocuSûr."));
    var offre = element("p", "kzp-offre");
    offre.appendChild(element("strong", "", "KAYZEN Perso, " + prixTexte()));
    offre.appendChild(d.createTextNode(" : sans quota et par lot, sur les trois outils. Résiliable à tout moment."));
    fenetre.appendChild(offre);
    var actions = element("div", "kzp-actions");
    var bPayer = element("button", "kzp-bouton kzp-principal", "Passer à KAYZEN Perso");
    bPayer.type = "button";
    bPayer.addEventListener("click", function () { payer(bPayer); });
    actions.appendChild(bPayer);
    if (!connecte) {
      var lien = element("a", "kzp-bouton", "Créer un compte gratuit");
      lien.href = API + "/connexion?retour=" + encodeURIComponent(location.href);
      actions.appendChild(lien);
    }
    var fermer = element("button", "kzp-bouton kzp-discret", "Plus tard");
    fermer.type = "button";
    fermer.addEventListener("click", function () { fenetre.close(); });
    actions.appendChild(fermer);
    fenetre.appendChild(actions);
    fenetre.appendChild(element("p", "kzp-mention", "Prix TTC. " + (Date.now() >= Date.UTC(2026, 11, 31, 23) ? "TVA non applicable, art. L. 233-3 du CIBS." : "TVA non applicable, art. 293 B du CGI.")));
    d.body.appendChild(fenetre);
    if (typeof fenetre.showModal === "function") fenetre.showModal(); else fenetre.setAttribute("open", "");
    bPayer.focus();
  }

  /* ── Essai ──────────────────────────────────────────────────────────── */
  function unEssai(action) {
    var viaScript = w.KayzenCompte && typeof w.KayzenCompte.essai === "function";
    var p = viaScript
      ? Promise.resolve(w.KayzenCompte.essai(SITE, action)).then(function (c) { return { statut: 200, corps: c || {} }; }, function () { return null; })
      : appel("/api/essai", { site: SITE, action: action });
    return p.then(function (r) {
      if (!r || r.statut >= 500 || r.statut === 404) return { autorise: true, inconnu: true };
      var c = r.corps;
      var autorise = c.autorise !== undefined ? !!c.autorise : c.allowed !== undefined ? !!c.allowed : r.statut < 400;
      var restant = typeof c.restant === "number" ? c.restant : typeof c.remaining === "number" ? c.remaining : null;
      return { autorise: autorise && r.statut < 400, restant: restant };
    });
  }

  /** Nombre de fichiers du lot autorisés (0 à nombre). Sans service : tous. */
  function essaiLot(action, nombre) {
    nombre = Math.max(1, nombre | 0 || 1);
    return lireEtat().then(function (etat) {
      if (!etat) return nombre; // service indisponible : site inchangé
      if (etat.abonne) { mesure("essai"); return nombre; }
      var i = 0, dernier = null;
      function suivant() {
        if (i >= nombre) {
          mesure("essai");
          if (dernier && dernier.restant !== null && dernier.restant !== undefined)
            annoncer(dernier.restant > 0
              ? "Il vous reste " + dernier.restant + " traitement" + (dernier.restant > 1 ? "s" : "") + " gratuit" + (dernier.restant > 1 ? "s" : "") + " aujourd'hui."
              : "C'était votre dernier traitement gratuit du jour.");
          return nombre;
        }
        return unEssai(action).then(function (r) {
          if (r.inconnu) return nombre;
          if (!r.autorise) {
            mesure("quota_atteint");
            proposer(nombre > 1 ? "lot" : "quota", etat.connecte);
            return i;
          }
          dernier = r;
          i++;
          return suivant();
        });
      }
      return suivant();
    });
  }
  function essai(action, nombre) { nombre = Math.max(1, nombre | 0 || 1); return essaiLot(action, nombre).then(function (k) { return k >= nombre; }); }

  /* ── Retour de paiement, prix du catalogue ──────────────────────────── */
  function apresAchat() {
    if (!retourPaiement) return;
    var essais = 0;
    (function verifier() {
      lireEtat(true).then(function (etat) {
        if (etat && etat.abonne) { annoncer("Merci ! KAYZEN Perso est actif : traitements sans limite et par lot."); return; }
        if (++essais < 5) setTimeout(verifier, 2000);
      });
    })();
  }

  function prixCatalogue() {
    fetch(API + "/offres.json", { credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (cat) {
      if (!cat) return;
      var liste = Array.isArray(cat) ? cat : cat.offres || [];
      if (!Array.isArray(liste) && typeof liste === "object") liste = Object.keys(liste).map(function (k) { var o = liste[k]; o.id = o.id || k; return o; });
      liste.forEach(function (o) {
        if (idOffre(o) !== OFFRE) return;
        var p = o.prix !== undefined ? o.prix : o.prix_mensuel !== undefined ? o.prix_mensuel : o.montant;
        if (typeof p === "object" && p) p = p.mois !== undefined ? p.mois : p.mensuel;
        if (typeof p === "string") p = parseFloat(p.replace(",", "."));
        if (typeof p === "number" && p > 0 && p < 1000) {
          PRIX = p > 100 && Math.round(p) === p ? p / 100 : p; // centimes tolérés
          prixConnu = true;
          appliquerPrix();
          suivrePrix();
        }
      });
    }, function () { /* prix affiché par défaut */ });
  }

  /* Prix du catalogue reporté sur les [data-kz-prix], y compris ceux affichés après une
     navigation interne (sites en React) : on n'écrit que si le texte diffère. */
  var prixConnu = false;
  function appliquerPrix() {
    if (!prixConnu) return;
    var cibles = d.querySelectorAll("[data-kz-prix]"), texte = prixTexte();
    for (var i = 0; i < cibles.length; i++) if (cibles[i].textContent !== texte) cibles[i].textContent = texte;
  }
  var observateur = null, prixPlanifie = false;
  function suivrePrix() {
    if (observateur || typeof MutationObserver !== "function" || !d.body) return;
    observateur = new MutationObserver(function () {
      if (prixPlanifie) return;
      prixPlanifie = true;
      setTimeout(function () { prixPlanifie = false; appliquerPrix(); }, 50);
    });
    observateur.observe(d.body, { childList: true, subtree: true });
  }

  function demarrer() {
    // Boutons « Passer à KAYZEN Perso » : écoute déléguée sur le document, pour que les
    // boutons affichés après une navigation interne (Next.js) marchent aussi.
    d.addEventListener("click", function (e) {
      var cible = e.target && e.target.closest ? e.target.closest("[data-kz-payer]") : null;
      if (cible && !cible.disabled) { e.preventDefault(); payer(cible); }
    });
    apresAchat();
    prixCatalogue();
    lireEtat();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", demarrer); else demarrer();

  w.KayzenPerso = { essai: essai, essaiLot: essaiLot, payer: function (b) { payer(b); }, etat: function () { return lireEtat(); }, proposer: function (r) { return lireEtat().then(function (e) { proposer(r || "lot", !!(e && e.connecte)); }); }, offre: OFFRE };
})();
