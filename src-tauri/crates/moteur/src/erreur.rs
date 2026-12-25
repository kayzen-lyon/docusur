use std::fmt;

use serde::{Deserialize, Serialize};

pub type Resultat<T> = Result<T, Erreur>;

/// Causes que l'interface sait expliquer. Tout le reste est `Interne`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Code {
    /// Le document est protégé par mot de passe ou par des restrictions.
    Protege,
    /// Ce n'est pas un PDF, ou il est trop abîmé.
    Illisible,
    SansPage,
    PageInconnue,
    /// Censure : le texte cherché est absent.
    AucuneOccurrence,
    Interne,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Erreur {
    pub code: Code,
    pub message: String,
    /// Rang du fichier en cause, quand il y en a plusieurs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fichier: Option<usize>,
}

impl Erreur {
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        Self { code, message: message.into(), fichier: None }
    }

    pub fn du_fichier(self, rang: usize) -> Self {
        Self { fichier: Some(rang), ..self }
    }
}

impl fmt::Display for Erreur {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for Erreur {}

impl From<mupdf::Error> for Erreur {
    fn from(erreur: mupdf::Error) -> Self {
        Self::new(Code::Interne, format!("Le moteur PDF a échoué : {erreur}"))
    }
}

impl From<std::io::Error> for Erreur {
    fn from(erreur: std::io::Error) -> Self {
        Self::new(Code::Interne, format!("Lecture ou écriture impossible : {erreur}"))
    }
}
