// DocuSûr pour Windows : la même application que le site, servie depuis les
// fichiers installés. Aucun serveur, aucune connexion : les documents restent
// sur l'ordinateur. L'interface n'a accès à aucune commande du système.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod contenu;

use tauri::webview::NewWindowResponse;
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

const FENETRE: &str = "principale";
const PROTOCOLE: &str = "docusur";
/// Sous Windows, WebView2 expose le protocole « docusur » à cette adresse.
const ORIGINE: &str = "http://docusur.localhost";

fn est_interne(url: &Url) -> bool {
    url.origin().ascii_serialization() == ORIGINE || matches!(url.scheme(), "blob" | "about")
}

/// Liens externes (site, e-mail, code source) : programme par défaut de Windows.
fn ouvrir_dehors(url: &Url) {
    if matches!(url.scheme(), "http" | "https" | "mailto") {
        if let Err(erreur) = tauri_plugin_opener::open_url(url.as_str(), None::<&str>) {
            eprintln!("Lien non ouvert : {erreur}");
        }
    }
}

fn creer_fenetre(app: &tauri::App) -> tauri::Result<()> {
    let adresse = Url::parse(ORIGINE).expect("adresse interne valide");
    WebviewWindowBuilder::new(app, FENETRE, WebviewUrl::External(adresse))
        .title("DocuSûr")
        .inner_size(1280.0, 860.0)
        .min_inner_size(400.0, 500.0)
        .center()
        .zoom_hotkeys_enabled(true)
        // Sans cela, Tauri intercepte les fichiers déposés avant l'interface.
        .disable_drag_drop_handler()
        // Lu par src/lib/native.ts.
        .initialization_script("window.__DOCUSUR_BUREAU__ = true;")
        .on_navigation(|url| {
            let interne = est_interne(url);
            if !interne {
                ouvrir_dehors(url);
            }
            interne
        })
        .on_new_window(|url, _| {
            ouvrir_dehors(&url);
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        // Un second lancement ramène la fenêtre déjà ouverte au premier plan.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(fenetre) = app.get_webview_window(FENETRE) {
                let _ = fenetre.unminimize();
                let _ = fenetre.set_focus();
            }
        }))
        .register_asynchronous_uri_scheme_protocol(PROTOCOLE, |contexte, requete, repondre| {
            let racine = contexte.app_handle().path().resource_dir().map(|d| d.join("app"));
            std::thread::spawn(move || match racine {
                Ok(racine) => repondre.respond(contenu::servir(&racine, requete.uri().path())),
                Err(erreur) => repondre.respond(
                    tauri::http::Response::builder()
                        .status(500)
                        .body(erreur.to_string().into_bytes())
                        .unwrap_or_default(),
                ),
            });
        })
        .setup(|app| Ok(creer_fenetre(app)?))
        .run(tauri::generate_context!())
        .expect("DocuSûr n'a pas pu démarrer");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distingue_les_liens_internes() {
        for (adresse, attendu) in [
            ("http://docusur.localhost/outils", true),
            ("blob:http://docusur.localhost/123", true),
            ("https://docusur.kayzen-lyon.com/", false),
            ("http://docusur.localhost.exemple.com/", false),
            ("file:///C:/Windows/win.ini", false),
        ] {
            assert_eq!(est_interne(&Url::parse(adresse).unwrap()), attendu, "{adresse}");
        }
    }
}
