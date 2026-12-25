// Initialisation avant le premier affichage : thème et réglages d'accessibilité.
// Chargé de façon synchrone dans le <head> (la CSP n'autorise pas les scripts inline),
// donc aucun flash en thème sombre ni changement de taille de texte au démarrage.
// Clair par défaut ; « sombre » seulement si le visiteur l'a choisi. Jamais « système ».
// Les clés doivent rester alignées sur ThemeToggle.tsx et AccessibilityToggle.tsx.
(function () {
  var root = document.documentElement;
  var dark = false;
  try {
    dark = localStorage.getItem("docusur-theme") === "dark";
  } catch (e) {}
  root.classList.add(dark ? "dark" : "light");
  try {
    var a11y = JSON.parse(localStorage.getItem("docusur-a11y") || "null");
    if (a11y) {
      var sizes = ["100%", "112%", "125%"];
      if (a11y.fontSize > 0 && sizes[a11y.fontSize]) root.style.fontSize = sizes[a11y.fontSize];
      if (a11y.highContrast) root.classList.add("high-contrast");
      if (a11y.dyslexicFont) root.classList.add("dyslexic-font");
      if (a11y.oled) root.classList.add("oled");
    }
  } catch (e) {}
  // Application Android : la page occupe tout l'écran, barres du système comprises.
  if (window.Capacitor) {
    var vue = document.querySelector('meta[name="viewport"]');
    if (vue) vue.setAttribute("content", "width=device-width, initial-scale=1.0, viewport-fit=cover");
  }
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0b1626" : "#ffffff");
})();
