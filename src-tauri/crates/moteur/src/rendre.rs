use std::path::Path;

use mupdf::pdf::PdfDocument;
use mupdf::{Colorspace, Matrix, Rect};
use serde::{Deserialize, Serialize};

use crate::erreur::Resultat;
use crate::images::Image;
use crate::ouvrir::{choisir, compter, ouvrir};
use crate::repartir::{coeurs, repartir};
use crate::{Bilan, Infos, Sortie, Suivi};

/// Mêmes plafonds que le site (src/lib/pdf/shared.ts).
const COTE_MAX: f32 = 16_000.0;
const PIXELS_MAX: f32 = 50_000_000.0;
/// Pixels rendus en même temps, tous fils confondus (environ 1 Go : la trame et sa copie).
const PIXELS_ENSEMBLE: f32 = 160_000_000.0;
const COTE_VIGNETTE: u32 = 96;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Jpg,
    Png,
}

pub struct PageRendue {
    pub image: Image,
    pub points: (f32, f32),
    pub reduite: bool,
}

/// Rend une page sur fond blanc, annotations et champs compris.
pub fn rendre_page(doc: &PdfDocument, page: usize, echelle: f32) -> Resultat<PageRendue> {
    let page = doc.load_page(page as i32)?;
    let cadre = page.bounds()?;
    let points = ((cadre.x1 - cadre.x0).max(1.0), (cadre.y1 - cadre.y0).max(1.0));
    let retenue = plafonner(points, echelle);
    let trame = page.to_pixmap(&Matrix::new_scale(retenue, retenue), &Colorspace::device_rgb(), false, true)?;
    let ligne = trame.width() as usize * 3;
    let pixels = trame.samples().chunks_exact(trame.stride() as usize).flat_map(|l| &l[..ligne]).copied().collect();
    Ok(PageRendue {
        image: Image { largeur: trame.width(), hauteur: trame.height(), pixels },
        points,
        reduite: retenue < echelle - 1e-6,
    })
}

fn plafonner((l, h): (f32, f32), echelle: f32) -> f32 {
    echelle.min(COTE_MAX / l.max(h)).min((PIXELS_MAX / (l * h)).sqrt())
}

/// Vrai si la page, à cette échelle, dépasse les plafonds.
pub fn depasse(cadre: Rect, echelle: f32) -> bool {
    plafonner(((cadre.x1 - cadre.x0).max(1.0), (cadre.y1 - cadre.y0).max(1.0)), echelle) < echelle
}

/// Nombre de fils : un par cœur, moins si l'une des pages est très grande.
pub fn fils_pour(doc: &PdfDocument, pages: &[usize], echelle: f32) -> Resultat<usize> {
    let mut pixels = 1.0f32;
    for &page in pages {
        let cadre = doc.load_page(page as i32)?.bounds()?;
        let points = ((cadre.x1 - cadre.x0).max(1.0), (cadre.y1 - cadre.y0).max(1.0));
        pixels = pixels.max(points.0 * points.1 * plafonner(points, echelle).powi(2));
    }
    Ok(coeurs().min((PIXELS_ENSEMBLE / pixels.max(1.0)) as usize).max(1))
}

pub fn rendre(
    fichier: &Path,
    pages: &[usize],
    ppp: f32,
    format: Format,
    qualite: u8,
    suivi: Suivi,
) -> Resultat<Bilan> {
    let doc = ouvrir(fichier)?;
    let total = compter(&doc)?;
    let traitees = choisir(pages, total)?;
    let echelle = ppp.clamp(36.0, 600.0) / 72.0;
    let fils = fils_pour(&doc, &traitees, echelle)?;
    drop(doc);

    let rendues = repartir(traitees.len(), fils, suivi, || ouvrir(fichier), |doc, i| {
        let page = rendre_page(doc, traitees[i], echelle)?;
        let octets = match format {
            Format::Jpg => page.image.jpeg(qualite)?,
            Format::Png => page.image.png(ppp)?,
        };
        let vignette = Some(page.image.vignette(COTE_VIGNETTE).jpeg(70)?);
        Ok((Sortie { octets, vignette }, page.reduite))
    })?;
    let reduites = rendues.iter().filter(|(_, reduite)| *reduite).count();
    Ok(Bilan {
        sorties: rendues.into_iter().map(|(sortie, _)| sortie).collect(),
        infos: Infos { pages: total, traitees, reduites, ..Default::default() },
    })
}
