//! Passerelle entre l'interface et la fenêtre Windows.
//!
//! La barre de titre est dessinée par l'interface (src/components/docusur/bureau).
//! Comme pour le moteur, elle s'adresse à `/__fenetre/…`, sur sa propre origine :
//! la liste des actions est fermée et leur seul paramètre est un nombre. Un
//! fichier enregistré se désigne par son numéro, jamais par son chemin.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::http::{Method, Response, StatusCode, Uri};
use tauri::webview::DownloadEvent;
use tauri::window::{Color, ProgressBarState, ProgressBarStatus};
use tauri::{Theme, UserAttentionType, WebviewWindow, WindowEvent};

pub const PREFIXE: &str = "/__fenetre/";
/// Fonds de page de src/index.css, pour les zones pas encore dessinées.
const CLAIR: Color = Color(255, 255, 255, 255);
const SOMBRE: Color = Color(13, 22, 33, 255);
/// Au-delà, la fenêtre s'affiche même si l'interface n'a rien dit.
const DELAI_AFFICHAGE: Duration = Duration::from_secs(4);

/// Documents que l'on peut ouvrir d'un clic. Le reste (programme, script…)
/// n'est que montré dans son dossier.
const OUVRABLES: [&str; 30] = [
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf", "txt", "md", "csv", "json", "xml",
    "epub", "zip", "png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "avif", "heic", "ico", "vcf",
];

struct Telechargement {
    url: String,
    chemin: PathBuf,
}

#[derive(Serialize)]
struct Enregistre<'a> {
    numero: usize,
    nom: &'a str,
    reussi: bool,
    ouvrable: bool,
}

#[derive(Default)]
pub struct Fenetre {
    /// Un traitement est en cours : fermer demande une confirmation.
    occupee: AtomicBool,
    /// La question est posée ; une seconde demande de fermeture est suivie d'effet.
    demandee: AtomicBool,
    agrandie: AtomicBool,
    telechargements: Mutex<Vec<Telechargement>>,
}

impl Fenetre {
    pub fn repondre(&self, fenetre: &WebviewWindow, methode: &Method, adresse: &Uri) -> Response<Vec<u8>> {
        let action = adresse.path().strip_prefix(PREFIXE).unwrap_or_default();
        let nombre = adresse.query().and_then(|q| q.strip_prefix("n=")).and_then(|n| n.parse().ok()).unwrap_or(0);
        let statut = if methode != Method::POST {
            StatusCode::METHOD_NOT_ALLOWED
        } else {
            match self.agir(fenetre, action, nombre) {
                Some(Ok(())) => StatusCode::NO_CONTENT,
                Some(Err(erreur)) => {
                    eprintln!("Fenêtre, {action} : {erreur}");
                    StatusCode::INTERNAL_SERVER_ERROR
                }
                None => StatusCode::NOT_FOUND,
            }
        };
        let mut reponse = Response::new(Vec::new());
        *reponse.status_mut() = statut;
        reponse
    }

    fn agir(&self, fenetre: &WebviewWindow, action: &str, nombre: usize) -> Option<tauri::Result<()>> {
        Some(match action {
            "prete" => {
                self.liberer();
                self.annoncer_taille(fenetre, true);
                fenetre.show().and_then(|()| fenetre.set_focus())
            }
            "reduire" => fenetre.minimize(),
            "agrandir" => fenetre.is_maximized().and_then(|m| if m { fenetre.unmaximize() } else { fenetre.maximize() }),
            "deplacer" => fenetre.start_dragging(),
            "fermer" => fenetre.close(),
            "rester" => {
                self.demandee.store(false, Ordering::Relaxed);
                Ok(())
            }
            "quitter" => fenetre.destroy(),
            "theme" => {
                let (theme, fond) = if nombre == 1 { (Theme::Dark, SOMBRE) } else { (Theme::Light, CLAIR) };
                fenetre.set_theme(Some(theme)).and_then(|()| fenetre.set_background_color(Some(fond)))
            }
            "progression" => {
                self.occupee.store(true, Ordering::Relaxed);
                barre(fenetre, ProgressBarStatus::Normal, nombre.min(100) as u64)
            }
            // 1 : un résultat (ou une erreur) attend l'utilisateur.
            "repos" => {
                self.liberer();
                if nombre == 1 && !fenetre.is_focused().unwrap_or(true) {
                    let _ = fenetre.request_user_attention(Some(UserAttentionType::Informational));
                }
                barre(fenetre, ProgressBarStatus::None, 0)
            }
            "ouvrir-fichier" => {
                let chemin = self.fichier(nombre)?;
                if ouvrable(&chemin) { ouvrir(&chemin) } else { montrer(&chemin) }
            }
            "montrer-fichier" => montrer(&self.fichier(nombre)?),
            _ => return None,
        })
    }

    fn liberer(&self) {
        self.occupee.store(false, Ordering::Relaxed);
        self.demandee.store(false, Ordering::Relaxed);
    }

    fn fichier(&self, numero: usize) -> Option<PathBuf> {
        self.telechargements.lock().ok()?.get(numero).map(|t| t.chemin.clone())
    }

    pub fn evenement(&self, fenetre: &WebviewWindow, evenement: &WindowEvent) {
        match evenement {
            WindowEvent::Resized(_) => self.annoncer_taille(fenetre, false),
            WindowEvent::CloseRequested { api, .. }
                if self.occupee.load(Ordering::Relaxed) && !self.demandee.swap(true, Ordering::Relaxed) =>
            {
                api.prevent_close();
                let _ = fenetre.unminimize();
                annoncer(fenetre, "fermeture", &());
            }
            _ => {}
        }
    }

    fn annoncer_taille(&self, fenetre: &WebviewWindow, toujours: bool) {
        let agrandie = fenetre.is_maximized().unwrap_or(false);
        if self.agrandie.swap(agrandie, Ordering::Relaxed) != agrandie || toujours {
            annoncer(fenetre, "agrandie", &agrandie);
        }
    }

    /// Enregistre sans la bulle d'Edge ; l'interface affiche son propre message.
    pub fn telecharger(&self, fenetre: Option<WebviewWindow>, evenement: DownloadEvent<'_>) -> bool {
        let Ok(mut connus) = self.telechargements.lock() else { return true };
        match evenement {
            DownloadEvent::Requested { url, destination } => {
                *destination = nom_libre(destination, |c| c.exists() || connus.iter().any(|t| t.chemin == c));
                connus.push(Telechargement { url: url.into(), chemin: destination.clone() });
            }
            DownloadEvent::Finished { url, success, .. } => {
                let Some(numero) = connus.iter().rposition(|t| t.url == url.as_str()) else { return true };
                let chemin = &connus[numero].chemin;
                let nom = chemin.file_name().unwrap_or_default().to_string_lossy();
                let nouvelle = Enregistre { numero, nom: &nom, reussi: success, ouvrable: ouvrable(chemin) };
                if let Some(fenetre) = fenetre {
                    annoncer(&fenetre, "telechargement", &nouvelle);
                }
            }
            _ => {}
        }
        true
    }
}

/// La fenêtre naît cachée : elle n'apparaît qu'une fois l'interface dessinée.
pub fn afficher_au_plus_tard(fenetre: WebviewWindow) {
    std::thread::spawn(move || {
        std::thread::sleep(DELAI_AFFICHAGE);
        if !fenetre.is_visible().unwrap_or(false) {
            let _ = fenetre.show();
        }
    });
}

/// Émet « docusur:nom » dans la page.
fn annoncer(fenetre: &WebviewWindow, nom: &str, detail: &impl Serialize) {
    if let Ok(detail) = serde_json::to_string(detail) {
        let _ = fenetre.eval(format!("window.dispatchEvent(new CustomEvent('docusur:{nom}',{{detail:{detail}}}))"));
    }
}

fn barre(fenetre: &WebviewWindow, status: ProgressBarStatus, progress: u64) -> tauri::Result<()> {
    fenetre.set_progress_bar(ProgressBarState { status: Some(status), progress: Some(progress) })
}

fn ouvrable(chemin: &Path) -> bool {
    let extension = chemin.extension().unwrap_or_default().to_string_lossy().to_ascii_lowercase();
    OUVRABLES.contains(&extension.as_str())
}

fn ouvrir(chemin: &Path) -> tauri::Result<()> {
    tauri_plugin_opener::open_path(chemin, None::<&str>).map_err(|e| tauri::Error::Anyhow(e.into()))
}

fn montrer(chemin: &Path) -> tauri::Result<()> {
    tauri_plugin_opener::reveal_item_in_dir(chemin).map_err(|e| tauri::Error::Anyhow(e.into()))
}

/// « rapport.pdf », puis « rapport (1).pdf »… : ne jamais écraser un fichier.
fn nom_libre(voulu: &Path, pris: impl Fn(&Path) -> bool) -> PathBuf {
    let base = voulu.file_stem().unwrap_or_default().to_string_lossy();
    let extension = voulu.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    std::iter::once(voulu.to_path_buf())
        .chain((1..).map(|i| voulu.with_file_name(format!("{base} ({i}){extension}"))))
        .find(|chemin| !pris(chemin))
        .unwrap_or_else(|| voulu.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn n_ecrase_jamais_un_fichier() {
        let pris = [Path::new("C:/T/rapport.pdf"), Path::new("C:/T/rapport (1).pdf")];
        assert_eq!(nom_libre(Path::new("C:/T/rapport.pdf"), |c| pris.contains(&c)), Path::new("C:/T/rapport (2).pdf"));
        assert_eq!(nom_libre(Path::new("C:/T/autre.pdf"), |c| pris.contains(&c)), Path::new("C:/T/autre.pdf"));
        assert_eq!(nom_libre(Path::new("C:/T/a.b.zip"), |c| c == Path::new("C:/T/a.b.zip")), Path::new("C:/T/a.b (1).zip"));
    }

    #[test]
    fn n_ouvre_que_des_documents() {
        assert!(ouvrable(Path::new("C:/T/rapport.PDF")));
        for nom in ["outil.exe", "script.js", "page.html", "raccourci.lnk", "sans-extension"] {
            assert!(!ouvrable(Path::new(nom)), "{nom}");
        }
    }
}
