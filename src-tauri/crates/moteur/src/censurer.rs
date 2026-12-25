use std::path::Path;

use mupdf::pdf::{PdfPage, PdfRedactLineArtMethod, PdfRedactOptions};
use mupdf::text_page::SearchHitResponse;
use mupdf::{Quad, TextPageFlags};

use crate::enregistrer::enregistrer;
use crate::erreur::{Code, Erreur, Resultat};
use crate::ouvrir::{compter, ouvrir};
use crate::{Bilan, Infos, Suivi};

/// Supprimer un texte peut en rapprocher deux autres : on recommence tant qu'il en reste.
const PASSES: usize = 20;

/// Supprime chaque occurrence du flux de la page et la couvre d'un bloc noir.
/// Dans une image, seuls les pixels couverts sont noircis.
pub fn censurer(fichier: &Path, termes: &[String], suivi: Suivi) -> Resultat<Bilan> {
    let doc = ouvrir(fichier)?;
    let pages = compter(&doc)?;
    let mut infos = Infos { pages, ..Default::default() };
    for i in 0..pages {
        let (occurrences, incomplet) = censurer_page(&mut doc.load_pdf_page(i as i32)?, termes)?;
        infos.occurrences += occurrences;
        infos.incomplet |= incomplet;
        suivi(i + 1, pages);
    }
    if infos.occurrences == 0 {
        return Err(Erreur::new(Code::AucuneOccurrence, "Aucune occurrence trouvée : rien n'a été censuré."));
    }
    Ok(Bilan { sorties: vec![enregistrer(&doc)?.into()], infos })
}

fn censurer_page(page: &mut PdfPage, termes: &[String]) -> Resultat<(usize, bool)> {
    let options = PdfRedactOptions {
        black_boxes: true,
        line_art: PdfRedactLineArtMethod::RemoveIfCovered,
        ..PdfRedactOptions::mupdf_default()
    };
    let mut supprimees = 0;
    for _ in 0..PASSES {
        let mut trouvees = 0;
        for terme in termes {
            // Une occurrence coupée par un retour à la ligne a plusieurs cadres.
            let mut occurrences: Vec<Vec<Quad>> = Vec::new();
            // Sans cette option, un mot coupé par un trait d'union échappe à la recherche.
            page.to_text_page(TextPageFlags::DEHYPHENATE)?.search_cb(terme, &mut occurrences, |liste, cadres| {
                liste.push(cadres.to_vec());
                SearchHitResponse::ContinueSearch
            })?;
            for cadres in occurrences.into_iter().filter(|c| !c.is_empty()) {
                page.add_redact_annotation(cadres)?;
                trouvees += 1;
            }
        }
        if trouvees == 0 {
            return Ok((supprimees, false));
        }
        page.apply_redactions_with_options(options)?;
        supprimees += trouvees;
    }
    Ok((supprimees, true))
}
