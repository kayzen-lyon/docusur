//! Sert les fichiers du site installés avec l'application (dossier « app »).
//! Mêmes règles que Cloudflare : pages prérendues, politique de sécurité propre
//! au cadre HEIC, coquille de l'application pour une adresse inconnue.

use std::path::{Path, PathBuf};

use percent_encoding::percent_decode_str;
use tauri::http::{header, Response, StatusCode};

/// Aucun domaine extérieur : l'application ne se connecte à rien.
const CSP: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; script-src-attr 'none'; \
worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; \
font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'self'; manifest-src 'self'; object-src 'none'; \
base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

/// Cadre isolé de conversion HEIC : heic2any exige « unsafe-eval » (voir public/_headers).
const CSP_HEIC: &str = "default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src blob:; \
connect-src blob: data:; img-src blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

fn type_mime(fichier: &Path) -> &'static str {
    let extension = fichier
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    match extension.as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "webmanifest" => "application/manifest+json",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "txt" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        "gz" => "application/gzip",
        "pdf" => "application/pdf",
        "vcf" => "text/vcard; charset=utf-8",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        _ => "application/octet-stream",
    }
}

/// Chemin relatif sûr, ou `None` s'il pourrait sortir du dossier de l'application.
fn chemin_relatif(chemin_url: &str) -> Option<PathBuf> {
    let decode = percent_decode_str(chemin_url).decode_utf8().ok()?;
    let mut relatif = PathBuf::new();
    for segment in decode.split('/').filter(|s| !s.is_empty() && *s != ".") {
        if segment == ".." || segment.contains(['\\', ':', '\0']) {
            return None;
        }
        relatif.push(segment);
    }
    Some(relatif)
}

/// Fichiers à essayer, dans l'ordre, avec le statut à renvoyer.
fn candidats(racine: &Path, relatif: &Path) -> Vec<(PathBuf, StatusCode)> {
    let cible = racine.join(relatif);
    if relatif.extension().is_some() {
        return vec![(cible, StatusCode::OK)];
    }
    vec![
        (cible.join("index.html"), StatusCode::OK),
        (cible.with_extension("html"), StatusCode::OK),
        (racine.join("app-shell.html"), StatusCode::NOT_FOUND),
    ]
}

fn refus(statut: StatusCode) -> Response<Vec<u8>> {
    let mut reponse = Response::new(Vec::new());
    *reponse.status_mut() = statut;
    reponse
}

pub fn servir(racine: &Path, chemin_url: &str) -> Response<Vec<u8>> {
    let Some(relatif) = chemin_relatif(chemin_url) else {
        return refus(StatusCode::FORBIDDEN);
    };
    let trouve = candidats(racine, &relatif)
        .into_iter()
        .find_map(|(fichier, statut)| std::fs::read(&fichier).ok().map(|corps| (fichier, statut, corps)));
    let Some((fichier, statut, corps)) = trouve else {
        return refus(StatusCode::NOT_FOUND);
    };

    let mime = type_mime(&fichier);
    let mut reponse = Response::builder()
        .status(statut)
        .header(header::CONTENT_TYPE, mime)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    if mime.starts_with("text/html") {
        let csp = if relatif.starts_with("heic-frame") { CSP_HEIC } else { CSP };
        reponse = reponse.header(header::CONTENT_SECURITY_POLICY, csp);
    }
    reponse
        .body(corps)
        .unwrap_or_else(|_| refus(StatusCode::INTERNAL_SERVER_ERROR))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Petit site d'essai, supprimé à la fin du test.
    struct Site(PathBuf);

    impl Site {
        fn nouveau(nom: &str) -> Self {
            let racine = std::env::temp_dir().join(format!("docusur-test-{}-{nom}", std::process::id()));
            for (fichier, contenu) in [
                ("app/index.html", "accueil"),
                ("app/app-shell.html", "coquille"),
                ("app/outils/fusionner/index.html", "fusionner"),
                ("app/heic-frame/index.html", "cadre"),
                ("app/assets/a.js", "js"),
                ("secret.txt", "secret"),
            ] {
                let chemin = racine.join(fichier);
                std::fs::create_dir_all(chemin.parent().unwrap()).unwrap();
                std::fs::write(chemin, contenu).unwrap();
            }
            Site(racine)
        }

        fn lire(&self, url: &str) -> (u16, String, Option<String>) {
            let r = servir(&self.0.join("app"), url);
            let csp = r.headers().get("content-security-policy").map(|v| v.to_str().unwrap().to_owned());
            (r.status().as_u16(), String::from_utf8(r.into_body()).unwrap(), csp)
        }
    }

    impl Drop for Site {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn sert_les_pages_prerendues() {
        let site = Site::nouveau("pages");
        assert_eq!(site.lire("/").1, "accueil");
        assert_eq!(site.lire("/outils/fusionner").1, "fusionner");
        assert_eq!(site.lire("/outils/fusionner/").1, "fusionner");
        assert_eq!(site.lire("/assets/a.js"), (200, "js".into(), None));
    }

    #[test]
    fn adresse_inconnue_recoit_la_coquille() {
        let site = Site::nouveau("inconnue");
        let (statut, corps, _) = site.lire("/nimporte");
        assert_eq!((statut, corps.as_str()), (404, "coquille"));
        assert_eq!(site.lire("/assets/absent.js").0, 404);
    }

    #[test]
    fn refuse_de_sortir_du_dossier() {
        let site = Site::nouveau("sortie");
        for url in ["/../secret.txt", "/%2e%2e/secret.txt", "/..%5Csecret.txt", "/C:/Windows/win.ini", "/a%00.js"] {
            assert_eq!(site.lire(url).0, 403, "{url}");
        }
    }

    #[test]
    fn seul_le_cadre_heic_autorise_l_evaluation() {
        let site = Site::nouveau("csp");
        assert!(!site.lire("/").2.unwrap().contains("'unsafe-eval'"));
        assert!(!site.lire("/").2.unwrap().contains("https:"));
        assert!(site.lire("/heic-frame").2.unwrap().contains("'unsafe-eval'"));
    }
}
