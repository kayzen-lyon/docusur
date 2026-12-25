//! Moteur PDF natif de DocuSûr.
//!
//! Il ne connaît ni l'interface ni Tauri : une [`Demande`] désigne des fichiers
//! sur le disque, [`executer`] rend des fichiers en mémoire. Les originaux ne
//! sont jamais modifiés. L'application le lance dans un processus séparé
//! (voir [`processus`]) : un document piégé ou abîmé ne peut pas la fermer.

mod assembler;
mod censurer;
mod compresser;
mod enregistrer;
mod erreur;
mod images;
pub mod lancer;
#[cfg(feature = "ocr")]
mod ocr;
mod ouvrir;
mod polices;
pub mod processus;
mod rendre;
mod repartir;

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

pub use assembler::Separateur;
pub use compresser::Niveau;
pub use erreur::{Code, Erreur, Resultat};
pub use rendre::Format;

/// Traitement demandé par l'interface. Les pages sont numérotées à partir de 0.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "kebab-case")]
pub enum Demande {
    /// Compte les pages, sans rien produire.
    Compter { fichier: PathBuf },
    Compresser { fichier: PathBuf, niveau: Niveau },
    Fusionner { fichiers: Vec<PathBuf>, separateur: Separateur, signets: Option<Vec<String>> },
    /// Chaque groupe de pages devient un fichier.
    Decouper { fichier: PathBuf, groupes: Vec<Vec<usize>> },
    /// `pages` vide : tout le document.
    Rendre { fichier: PathBuf, pages: Vec<usize>, ppp: f32, format: Format, qualite: u8 },
    Censurer { fichier: PathBuf, termes: Vec<String> },
    /// Lit quelques pages et rend leur texte sous forme de calque.
    #[cfg(feature = "ocr")]
    OcrLire { fichier: PathBuf, pages: Vec<usize>, langues: PathBuf, brouillon: PathBuf },
    /// Pose les calques sur les pages d'origine.
    #[cfg(feature = "ocr")]
    OcrAssembler { fichier: PathBuf, pages: Vec<usize>, calques: Vec<PathBuf> },
}

/// Fichier produit, en mémoire.
#[derive(Debug, Default)]
pub struct Sortie {
    pub octets: Vec<u8>,
    /// Vignette JPEG, pour les pages rendues en images.
    pub vignette: Option<Vec<u8>>,
}

impl From<Vec<u8>> for Sortie {
    fn from(octets: Vec<u8>) -> Self {
        Self { octets, vignette: None }
    }
}

/// Résultat d'un traitement. L'interface en tire son message.
#[derive(Debug, Default)]
pub struct Bilan {
    pub sorties: Vec<Sortie>,
    pub infos: Infos,
}

#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Infos {
    /// Pages du document d'origine (ou du document fusionné).
    pub pages: usize,
    /// Numéros (à partir de 0) des pages traitées, dans l'ordre des sorties.
    pub traitees: Vec<usize>,
    /// Pages blanches intercalées.
    pub blanches: usize,
    /// Pages rendues à une résolution réduite pour tenir en mémoire.
    pub reduites: usize,
    /// Occurrences censurées.
    pub occurrences: usize,
    /// Des occurrences ont pu subsister.
    pub incomplet: bool,
    /// OCR : texte de chaque page, et pages qui en avaient déjà.
    pub textes: Vec<String>,
    pub lisibles: usize,
}

/// Reçoit l'avancement : pages faites, pages à faire.
pub type Suivi<'a> = &'a (dyn Fn(usize, usize) + Sync);

/// Traitement prêt à commencer : les fichiers de travail sont créés.
pub struct Travail {
    demande: Demande,
    #[cfg(feature = "ocr")]
    brouillon: Option<ocr::Brouillon>,
}

impl Travail {
    /// Seule étape qui écrit sur le disque.
    pub fn preparer(demande: Demande) -> Resultat<Self> {
        Ok(Self {
            #[cfg(feature = "ocr")]
            brouillon: match &demande {
                Demande::OcrLire { brouillon, langues, .. } => Some(ocr::Brouillon::creer(brouillon, langues)?),
                _ => None,
            },
            demande,
        })
    }

    pub fn executer(self, suivi: Suivi) -> Resultat<Bilan> {
        match &self.demande {
            Demande::Compter { fichier } => Ok(Bilan {
                infos: Infos { pages: ouvrir::compter(&ouvrir::ouvrir(fichier)?)?, ..Default::default() },
                ..Default::default()
            }),
            Demande::Compresser { fichier, niveau } => compresser::compresser(fichier, *niveau, suivi),
            Demande::Fusionner { fichiers, separateur, signets } => {
                assembler::fusionner(fichiers, *separateur, signets.as_deref(), suivi)
            }
            Demande::Decouper { fichier, groupes } => assembler::decouper(fichier, groupes, suivi),
            Demande::Rendre { fichier, pages, ppp, format, qualite } => {
                rendre::rendre(fichier, pages, *ppp, *format, *qualite, suivi)
            }
            Demande::Censurer { fichier, termes } => censurer::censurer(fichier, termes, suivi),
            #[cfg(feature = "ocr")]
            Demande::OcrLire { fichier, pages, .. } => match self.brouillon {
                Some(brouillon) => ocr::reconnaitre(fichier, pages, brouillon, suivi),
                None => Err(Erreur::new(Code::Interne, "Fichier de travail absent.")),
            },
            #[cfg(feature = "ocr")]
            Demande::OcrAssembler { fichier, pages, calques } => ocr::assembler(fichier, pages, calques, suivi),
        }
    }
}

pub fn executer(demande: Demande, suivi: Suivi) -> Resultat<Bilan> {
    Travail::preparer(demande)?.executer(suivi)
}
