// DocuSûr pour Windows : la même application que le site, servie depuis les
// fichiers installés. Aucun serveur, aucune connexion : les documents restent
// sur l'ordinateur. L'interface n'a accès à aucune commande du système ; elle ne
// peut que confier des documents au moteur PDF (voir atelier.rs) et piloter sa
// propre fenêtre (voir fenetre.rs).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod atelier;
mod contenu;
mod fenetre;

use std::sync::Arc;
use std::time::Duration;

use atelier::Atelier;
use fenetre::Fenetre;
use tauri::webview::{NewWindowResponse, PermissionKind, PermissionResponse};
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

const FENETRE: &str = "principale";
const PROTOCOLE: &str = "docusur";
/// Sous Windows, WebView2 expose le protocole « docusur » à cette adresse.
const ORIGINE: &str = "http://docusur.localhost";

/// Le temps que la fenêtre s'affiche.
const DEMARRAGE: Duration = Duration::from_secs(2);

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
    let etat = Arc::new(Fenetre::default());
    app.manage(Arc::clone(&etat));
    let telechargements = Arc::clone(&etat);
    let fenetre = WebviewWindowBuilder::new(app, FENETRE, WebviewUrl::External(adresse))
        .title("DocuSûr")
        .inner_size(1280.0, 860.0)
        .min_inner_size(400.0, 500.0)
        .center()
        // La barre de titre est dessinée par l'interface (voir fenetre.rs).
        .decorations(false)
        .shadow(true)
        .visible(false)
        .zoom_hotkeys_enabled(true)
        // « Coller » du menu contextuel.
        .enable_clipboard_access()
        // Sinon WebView2 suspend le deuxième enregistrement à une demande d'autorisation.
        .on_permission_request(|_, permission| match permission {
            PermissionKind::AutomaticDownloads => PermissionResponse::Allow,
            _ => PermissionResponse::Default,
        })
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
        .on_download(move |vue, evenement| {
            telechargements.telecharger(vue.app_handle().get_webview_window(FENETRE), evenement)
        })
        .build()?;
    let suivie = fenetre.clone();
    fenetre.on_window_event(move |evenement| etat.evenement(&suivie, evenement));
    fenetre::afficher_au_plus_tard(fenetre);
    Ok(())
}

/// Dossier de travail du moteur. Une seule instance de l'application tourne :
/// ce qui s'y trouve au démarrage vient d'une session interrompue.
fn ouvrir_atelier(app: &tauri::App) -> Result<Atelier, Box<dyn std::error::Error>> {
    let tessdata = app.path().resource_dir()?.join("app").join("tessdata");
    Ok(Atelier::ouvrir(app.path().temp_dir()?.join("DocuSur"), tessdata, std::env::current_exe()?)?)
}

fn main() {
    // Relancé par l'application elle-même pour traiter un document.
    if std::env::args().nth(1).as_deref() == Some(moteur::processus::ARGUMENT) {
        std::process::exit(moteur::processus::servir());
    }
    tauri::Builder::default()
        // Un second lancement ramène la fenêtre déjà ouverte au premier plan.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(fenetre) = app.get_webview_window(FENETRE) {
                let _ = fenetre.unminimize();
                let _ = fenetre.set_focus();
            }
        }))
        // Taille et place de la fenêtre, d'une session à l'autre.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol(PROTOCOLE, |contexte, requete, repondre| {
            let racine = contexte.app_handle().path().resource_dir().map(|d| d.join("app"));
            let atelier = contexte.app_handle().try_state::<Arc<Atelier>>().map(|a| Arc::clone(&a));
            let fenetre = contexte.app_handle().get_webview_window(FENETRE);
            let etat = contexte.app_handle().try_state::<Arc<Fenetre>>().map(|f| Arc::clone(&f));
            std::thread::spawn(move || {
                let adresse = requete.uri();
                if let (Some(fenetre), Some(etat), true) = (fenetre, etat, adresse.path().starts_with(fenetre::PREFIXE)) {
                    return repondre.respond(etat.repondre(&fenetre, requete.method(), adresse));
                }
                repondre.respond(match (atelier, racine) {
                    (Some(atelier), _) if adresse.path().starts_with(atelier::PREFIXE) => {
                        atelier.repondre(requete.method(), adresse, requete.body())
                    }
                    (_, Ok(racine)) => contenu::servir(&racine, adresse.path()),
                    (_, Err(erreur)) => tauri::http::Response::builder()
                        .status(500)
                        .body(erreur.to_string().into_bytes())
                        .unwrap_or_default(),
                });
            });
        })
        .setup(|app| {
            // Sans dossier de travail, l'interface garde ses propres moteurs.
            match ouvrir_atelier(app) {
                Ok(atelier) => {
                    let atelier = Arc::new(atelier);
                    app.manage(Arc::clone(&atelier));
                    // Après l'ouverture de la fenêtre, pour ne pas la retarder.
                    std::thread::spawn(move || {
                        std::thread::sleep(DEMARRAGE);
                        atelier.preparer();
                    });
                }
                Err(erreur) => eprintln!("Moteur PDF indisponible : {erreur}"),
            }
            Ok(creer_fenetre(app)?)
        })
        .build(tauri::generate_context!())
        .expect("DocuSûr n'a pas pu démarrer")
        .run(|app, evenement| {
            if let RunEvent::Exit = evenement {
                if let Some(atelier) = app.try_state::<Arc<Atelier>>() {
                    atelier.fermer();
                }
            }
        });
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
