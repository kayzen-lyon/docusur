//! Passerelle entre l'interface et le moteur PDF.
//!
//! L'interface s'adresse à `/__moteur/…`, sur sa propre origine : ni commande
//! Tauri, ni autorisation à ouvrir. La liste des actions est fermée, et
//! l'interface ne désigne jamais un chemin : elle dépose un document et reçoit
//! un numéro. Les documents déposés vont dans un dossier temporaire, vidé à la
//! fermeture et au démarrage suivant.

use std::collections::HashMap;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use moteur::lancer::{Controle, Lanceur};
use moteur::processus::Avancement;
use moteur::{Bilan, Code, Demande, Erreur, Format, Infos, Niveau, Resultat, Separateur};
use serde::{Deserialize, Serialize};
use tauri::http::{header, Method, Response, StatusCode, Uri};

pub const PREFIXE: &str = "/__moteur/";
/// Durée maximale d'une attente ; l'interface redemande ensuite.
const PATIENCE: Duration = Duration::from_secs(2);
const LANGUES: [&str; 2] = ["fra", "eng"];

/// Comme [`Demande`], avec des numéros de document à la place des chemins.
#[derive(Debug, Deserialize)]
#[serde(tag = "action", rename_all = "kebab-case")]
enum Requete {
    Compter { fichier: u64 },
    Compresser { fichier: u64, niveau: Niveau },
    Fusionner { fichiers: Vec<u64>, separateur: Separateur, signets: Option<Vec<String>> },
    Decouper { fichier: u64, groupes: Vec<Vec<usize>> },
    Rendre { fichier: u64, pages: Vec<usize>, ppp: f32, format: Format, qualite: u8 },
    Censurer { fichier: u64, termes: Vec<String> },
    Ocr { fichier: u64, pages: Vec<usize> },
}

enum Travail {
    Simple(Demande),
    Ocr { fichier: PathBuf, pages: Vec<usize> },
}

#[derive(Default)]
struct EnCours {
    controle: Controle,
    etat: Mutex<Etat>,
    change: Condvar,
}

#[derive(Default)]
struct Etat {
    avancement: Avancement,
    fin: Option<Resultat<Bilan>>,
}

/// Réponse à « suivre ».
#[derive(Serialize)]
struct Nouvelles {
    #[serde(flatten)]
    avancement: Avancement,
    fini: bool,
    erreur: Option<Erreur>,
    infos: Option<Infos>,
    /// Tailles des fichiers produits et de leurs vignettes, dans l'ordre du résultat.
    sorties: Vec<[usize; 2]>,
}

pub struct Atelier {
    dossier: PathBuf,
    /// Données de reconnaissance livrées avec l'interface (`.traineddata.gz`).
    tessdata: PathBuf,
    lanceur: Lanceur,
    numero: AtomicU64,
    travaux: Mutex<HashMap<u64, Arc<EnCours>>>,
    langues: Mutex<()>,
}

impl Atelier {
    /// `dossier` appartient à l'application : son contenu est effacé.
    pub fn ouvrir(dossier: PathBuf, tessdata: PathBuf, programme: PathBuf) -> io::Result<Self> {
        let _ = std::fs::remove_dir_all(&dossier);
        std::fs::create_dir_all(&dossier)?;
        Ok(Self {
            dossier,
            tessdata,
            lanceur: Lanceur::new(programme),
            numero: AtomicU64::new(1),
            travaux: Mutex::default(),
            langues: Mutex::default(),
        })
    }

    /// Arrête les traitements et efface les documents déposés.
    pub fn fermer(&self) {
        if let Ok(travaux) = self.travaux.lock() {
            travaux.values().for_each(|t| t.controle.terminer());
        }
        self.lanceur.renvoyer();
        insister(|| std::fs::remove_dir_all(&self.dossier));
    }

    pub fn repondre(self: &Arc<Self>, methode: &Method, adresse: &Uri, corps: &[u8]) -> Response<Vec<u8>> {
        let action = adresse.path().strip_prefix(PREFIXE).unwrap_or_default();
        let (numero, rang) = parametres(adresse.query().unwrap_or_default());
        let resultat = match (methode.as_str(), action, numero) {
            ("POST", "deposer", None) => self.deposer(corps).map(|n| json(&n)),
            ("POST", "lancer", None) => self.lancer(corps).map(|n| json(&n)),
            ("GET", "suivre", Some(n)) => self.suivre(n).map(|n| json(&n)),
            ("POST", "resultat", Some(n)) => self.resultat(n, rang).map(|o| reponse(StatusCode::OK, "application/octet-stream", o)),
            ("POST", "annuler", Some(n)) => self.annuler(n).map(|()| json(&())),
            ("POST", "oublier", Some(n)) => {
                insister(|| std::fs::remove_file(self.document(n)));
                Ok(json(&()))
            }
            _ => return reponse(StatusCode::NOT_FOUND, "text/plain", Vec::new()),
        };
        resultat.unwrap_or_else(|erreur| {
            let corps = serde_json::to_vec(&erreur).unwrap_or_default();
            reponse(StatusCode::INTERNAL_SERVER_ERROR, "application/json", corps)
        })
    }

    fn suivant(&self) -> u64 {
        self.numero.fetch_add(1, Ordering::Relaxed)
    }

    fn document(&self, numero: u64) -> PathBuf {
        self.dossier.join(format!("{numero}.pdf"))
    }

    fn deposer(&self, corps: &[u8]) -> Resultat<u64> {
        let numero = self.suivant();
        std::fs::write(self.document(numero), corps)?;
        Ok(numero)
    }

    fn traduire(&self, requete: Requete) -> Travail {
        let f = |numero| self.document(numero);
        Travail::Simple(match requete {
            Requete::Compter { fichier } => Demande::Compter { fichier: f(fichier) },
            Requete::Compresser { fichier, niveau } => Demande::Compresser { fichier: f(fichier), niveau },
            Requete::Fusionner { fichiers, separateur, signets } => {
                Demande::Fusionner { fichiers: fichiers.into_iter().map(f).collect(), separateur, signets }
            }
            Requete::Decouper { fichier, groupes } => Demande::Decouper { fichier: f(fichier), groupes },
            Requete::Rendre { fichier, pages, ppp, format, qualite } => {
                Demande::Rendre { fichier: f(fichier), pages, ppp, format, qualite }
            }
            Requete::Censurer { fichier, termes } => Demande::Censurer { fichier: f(fichier), termes },
            Requete::Ocr { fichier, pages } => return Travail::Ocr { fichier: f(fichier), pages },
        })
    }

    fn lancer(self: &Arc<Self>, corps: &[u8]) -> Resultat<u64> {
        let requete = serde_json::from_slice(corps).map_err(|e| interne(format!("Demande incomprise : {e}")))?;
        let travail = self.traduire(requete);
        let numero = self.suivant();
        let en_cours = Arc::new(EnCours::default());
        self.travaux.lock().map_err(|_| interne("Moteur indisponible."))?.insert(numero, Arc::clone(&en_cours));
        let atelier = Arc::clone(self);
        std::thread::Builder::new().spawn(move || {
            let suivi = |fait, total| {
                if let Ok(mut etat) = en_cours.etat.lock() {
                    // Plusieurs pages avancent à la fois : ne jamais reculer.
                    if fait > etat.avancement.fait {
                        etat.avancement = Avancement { fait, total };
                        en_cours.change.notify_all();
                    }
                }
            };
            let fin = match &travail {
                Travail::Simple(demande) => atelier.lanceur.executer(demande, &en_cours.controle, &suivi),
                Travail::Ocr { fichier, pages } => atelier.ocr(numero, fichier, pages, &en_cours.controle, &suivi),
            };
            if let Ok(mut etat) = en_cours.etat.lock() {
                etat.fin = Some(fin);
            }
            en_cours.change.notify_all();
            atelier.preparer();
        })?;
        Ok(numero)
    }

    /// Tient un moteur prêt pour le prochain traitement.
    pub fn preparer(&self) {
        self.lanceur.preparer();
    }

    fn ocr(&self, numero: u64, fichier: &Path, pages: &[usize], controle: &Controle, suivi: moteur::Suivi) -> Resultat<Bilan> {
        let langues = self.preparer_langues()?;
        let brouillons = self.dossier.join(format!("ocr-{numero}"));
        std::fs::create_dir_all(&brouillons)?;
        let bilan = self.lanceur.ocr(fichier, pages, &langues, &brouillons, controle, suivi);
        let _ = std::fs::remove_dir_all(&brouillons);
        bilan
    }

    /// Décompresse les données de reconnaissance, à la première utilisation.
    fn preparer_langues(&self) -> Resultat<PathBuf> {
        let _seul = self.langues.lock().map_err(|_| interne("Langues indisponibles."))?;
        let dossier = self.dossier.join("langues");
        if LANGUES.iter().all(|l| dossier.join(format!("{l}.traineddata")).is_file()) {
            return Ok(dossier);
        }
        let provisoire = self.dossier.join("langues-en-cours");
        std::fs::create_dir_all(&provisoire)?;
        for langue in LANGUES {
            let source = std::fs::File::open(self.tessdata.join(format!("{langue}.traineddata.gz")))?;
            let mut cible = std::fs::File::create(provisoire.join(format!("{langue}.traineddata")))?;
            io::copy(&mut flate2::read::GzDecoder::new(io::BufReader::new(source)), &mut cible)?;
        }
        std::fs::rename(&provisoire, &dossier)?;
        Ok(dossier)
    }

    fn trouver(&self, numero: u64) -> Resultat<Arc<EnCours>> {
        let travaux = self.travaux.lock().map_err(|_| interne("Moteur indisponible."))?;
        travaux.get(&numero).cloned().ok_or_else(|| interne("Traitement inconnu."))
    }

    fn retirer(&self, numero: u64) -> Resultat<Arc<EnCours>> {
        let travail = self.trouver(numero)?;
        self.travaux.lock().map_err(|_| interne("Moteur indisponible."))?.remove(&numero);
        Ok(travail)
    }

    /// Attend une avancée, la fin, ou l'expiration du délai.
    fn suivre(&self, numero: u64) -> Resultat<Nouvelles> {
        let travail = self.trouver(numero)?;
        let etat = travail.etat.lock().map_err(|_| interne("Moteur indisponible."))?;
        let depart = etat.avancement;
        let (etat, _) = travail
            .change
            .wait_timeout_while(etat, PATIENCE, |e| e.fin.is_none() && e.avancement == depart)
            .map_err(|_| interne("Moteur indisponible."))?;
        let bilan = etat.fin.as_ref().and_then(|fin| fin.as_ref().ok());
        let nouvelles = Nouvelles {
            avancement: etat.avancement,
            fini: etat.fin.is_some(),
            erreur: etat.fin.as_ref().and_then(|fin| fin.as_ref().err().cloned()),
            infos: bilan.map(|b| b.infos.clone()),
            sorties: bilan.map_or_else(Vec::new, |b| {
                b.sorties.iter().map(|s| [s.octets.len(), s.vignette.as_ref().map_or(0, Vec::len)]).collect()
            }),
        };
        drop(etat);
        if nouvelles.erreur.is_some() {
            self.retirer(numero)?;
        }
        Ok(nouvelles)
    }

    /// Un des fichiers produits, suivi de sa vignette. Chacun n'est remis qu'une
    /// fois ; le traitement est oublié avec le dernier.
    fn resultat(&self, numero: u64, rang: usize) -> Resultat<Vec<u8>> {
        let travail = self.trouver(numero)?;
        let mut etat = travail.etat.lock().map_err(|_| interne("Moteur indisponible."))?;
        let Some(Ok(bilan)) = etat.fin.as_mut() else { return Err(interne("Traitement inachevé.")) };
        let sortie = bilan.sorties.get_mut(rang).map(std::mem::take).ok_or_else(|| interne("Fichier inconnu."))?;
        let termine = bilan.sorties.iter().all(|s| s.octets.is_empty());
        drop(etat);
        if termine {
            self.retirer(numero)?;
        }
        let mut octets = sortie.octets;
        octets.extend(sortie.vignette.unwrap_or_default());
        // WebView2 ne sait pas transmettre davantage en une réponse.
        if octets.is_empty() || u32::try_from(octets.len()).is_err() {
            return Err(interne("Fichier impossible à transmettre."));
        }
        Ok(octets)
    }

    fn annuler(&self, numero: u64) -> Resultat<()> {
        self.retirer(numero)?.controle.annuler();
        Ok(())
    }
}

/// « n=12&i=3 » : numéro du document ou du traitement, et rang du fichier.
fn parametres(requete: &str) -> (Option<u64>, usize) {
    let lire = |nom: &str| requete.split('&').find_map(|p| p.strip_prefix(nom)?.strip_prefix('='));
    (lire("n").and_then(|n| n.parse().ok()), lire("i").and_then(|i| i.parse().ok()).unwrap_or(0))
}

/// Windows refuse un moment d'effacer un fichier qu'un processus vient de quitter.
fn insister(effacer: impl Fn() -> io::Result<()>) {
    for _ in 0..20 {
        match effacer() {
            Err(erreur) if erreur.kind() != io::ErrorKind::NotFound => std::thread::sleep(Duration::from_millis(100)),
            _ => return,
        }
    }
}

fn interne(message: impl Into<String>) -> Erreur {
    Erreur::new(Code::Interne, message)
}

fn json(valeur: &impl Serialize) -> Response<Vec<u8>> {
    reponse(StatusCode::OK, "application/json", serde_json::to_vec(valeur).unwrap_or_default())
}

fn reponse(statut: StatusCode, mime: &'static str, corps: Vec<u8>) -> Response<Vec<u8>> {
    let mut reponse = Response::new(corps);
    *reponse.status_mut() = statut;
    let entetes = reponse.headers_mut();
    entetes.insert(header::CONTENT_TYPE, header::HeaderValue::from_static(mime));
    entetes.insert(header::CACHE_CONTROL, header::HeaderValue::from_static("no-store"));
    entetes.insert(header::X_CONTENT_TYPE_OPTIONS, header::HeaderValue::from_static("nosniff"));
    reponse
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Essai(Arc<Atelier>);

    impl Essai {
        /// Le programme n'existe pas : seule la passerelle est essayée ici.
        fn nouveau(nom: &str) -> Self {
            let dossier = std::env::temp_dir().join(format!("docusur-atelier-{}-{nom}", std::process::id()));
            Self(Arc::new(Atelier::ouvrir(dossier.clone(), dossier, "absent.exe".into()).unwrap()))
        }

        fn demander(&self, methode: Method, adresse: &str, corps: &[u8]) -> (u16, serde_json::Value) {
            let r = self.0.repondre(&methode, &adresse.parse().unwrap(), corps);
            (r.status().as_u16(), serde_json::from_slice(r.body()).unwrap_or_default())
        }
    }

    impl Drop for Essai {
        fn drop(&mut self) {
            self.0.fermer();
        }
    }

    #[test]
    fn les_documents_deposes_sont_effaces() {
        let essai = Essai::nouveau("depot");
        let numero = essai.demander(Method::POST, "/__moteur/deposer", b"%PDF").1.as_u64().unwrap();
        let chemin = essai.0.document(numero);
        assert_eq!(std::fs::read(&chemin).unwrap(), b"%PDF");
        essai.demander(Method::POST, &format!("/__moteur/oublier?n={numero}"), b"");
        assert!(!chemin.exists());
        essai.demander(Method::POST, "/__moteur/deposer", b"%PDF");
        essai.0.fermer();
        assert!(!essai.0.dossier.exists());
    }

    #[test]
    fn seules_les_actions_prevues_repondent() {
        let essai = Essai::nouveau("actions");
        for (methode, adresse) in [
            (Method::GET, "/__moteur/deposer"),
            (Method::GET, "/__moteur/resultat?n=1"),
            (Method::POST, "/__moteur/effacer?n=1"),
            (Method::POST, "/__moteur/oublier?n=../1"),
        ] {
            assert_eq!(essai.demander(methode, adresse, b"").0, 404, "{adresse}");
        }
        let chemin = br#"{"action":"compter","fichier":"C:/Windows/win.ini"}"#;
        assert_eq!(essai.demander(Method::POST, "/__moteur/lancer", chemin).0, 500);
        let interne = br#"{"action":"ocr-lire","fichier":1,"pages":[],"langues":"x","brouillon":"x"}"#;
        assert_eq!(essai.demander(Method::POST, "/__moteur/lancer", interne).0, 500);
    }

    #[test]
    fn un_moteur_absent_revient_en_erreur() {
        let essai = Essai::nouveau("absent");
        let numero = essai.demander(Method::POST, "/__moteur/lancer", br#"{"action":"compter","fichier":1}"#).1;
        let suivre = format!("/__moteur/suivre?n={numero}");
        let (statut, nouvelles) = essai.demander(Method::GET, &suivre, b"");
        assert_eq!((statut, nouvelles["erreur"]["code"].as_str()), (200, Some("interne")));
        // Oublié une fois l'échec transmis.
        assert_eq!(essai.demander(Method::GET, &suivre, b"").0, 500);
    }
}
