use mupdf::pdf::{PdfDocument, PdfWriteOptions};
use mupdf_sys::pdf_write_options;

use crate::erreur::Resultat;

// `PdfWriteOptions` n'a qu'un champ, de ce type : à taille égale, les deux
// représentations sont identiques. La version de mupdf est fixée dans
// Cargo.toml, et cette ligne arrête la compilation si la structure change.
const _: () = assert!(size_of::<PdfWriteOptions>() == size_of::<pdf_write_options>());

/// Options d'écriture, avec les réglages que mupdf-rs n'expose pas :
/// regroupement des objets (PDF 1.5) et effort de compression.
fn options(menage: i32, effort: i32) -> PdfWriteOptions {
    let mut brutes: pdf_write_options = unsafe { std::mem::transmute(PdfWriteOptions::default()) };
    brutes.do_garbage = menage;
    brutes.do_compress = 1;
    brutes.do_compress_images = 1;
    brutes.do_compress_fonts = 1;
    brutes.do_use_objstms = 1;
    brutes.compression_effort = effort;
    unsafe { std::mem::transmute(brutes) }
}

fn ecrire(doc: &PdfDocument, options: PdfWriteOptions) -> Resultat<Vec<u8>> {
    let mut octets = Vec::new();
    doc.write_to_with_options(&mut octets, options)?;
    Ok(octets)
}

/// Écriture courante : sans les objets devenus inutiles.
pub fn enregistrer(doc: &PdfDocument) -> Resultat<Vec<u8>> {
    ecrire(doc, options(2, 0))
}

/// Écriture la plus légère possible, sans toucher au contenu : doublons
/// réunis et flux recompressés à fond.
pub fn enregistrer_leger(doc: &PdfDocument) -> Resultat<Vec<u8>> {
    ecrire(doc, options(3, 100))
}
