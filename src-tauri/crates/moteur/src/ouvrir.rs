use std::path::Path;

use mupdf::pdf::PdfDocument;

use crate::erreur::{Code, Erreur, Resultat};

/// Ouvre un PDF lisible sans mot de passe.
pub fn ouvrir(fichier: &Path) -> Resultat<PdfDocument> {
    crate::polices::installer();
    let chemin = fichier
        .to_str()
        .ok_or_else(|| Erreur::new(Code::Interne, "Chemin de fichier illisible."))?;
    let doc = PdfDocument::open(chemin)
        .map_err(|_| Erreur::new(Code::Illisible, "Ce fichier n'est pas un PDF lisible, ou il est endommagé."))?;
    if doc.needs_password()? {
        return Err(protege());
    }
    Ok(doc)
}

/// Comme [`ouvrir`], mais refuse aussi un document à restrictions : en recopier
/// les pages dans un nouveau fichier les lèverait sans le dire.
pub fn ouvrir_sans_protection(fichier: &Path) -> Resultat<PdfDocument> {
    let doc = ouvrir(fichier)?;
    match doc.trailer()?.get_dict("Encrypt")? {
        Some(chiffrement) if !chiffrement.is_null()? => Err(protege()),
        _ => Ok(doc),
    }
}

fn protege() -> Erreur {
    Erreur::new(Code::Protege, "Ce PDF est protégé par mot de passe.")
}

/// Nombre de pages, toujours supérieur à zéro.
pub fn compter(doc: &PdfDocument) -> Resultat<usize> {
    match usize::try_from(doc.page_count()?) {
        Ok(n) if n > 0 => Ok(n),
        _ => Err(Erreur::new(Code::SansPage, "Ce document ne contient aucune page.")),
    }
}

/// Pages demandées, ou toutes si la liste est vide.
pub fn choisir(pages: &[usize], total: usize) -> Resultat<Vec<usize>> {
    if let Some(page) = pages.iter().find(|p| **p >= total) {
        return Err(Erreur::new(Code::PageInconnue, format!("La page {} n'existe pas.", page + 1)));
    }
    Ok(if pages.is_empty() { (0..total).collect() } else { pages.to_vec() })
}
