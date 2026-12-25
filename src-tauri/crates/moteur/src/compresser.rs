use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::enregistrer::enregistrer_leger;
use crate::erreur::Resultat;
use crate::images::{pdf_d_images, PageImage};
use crate::ouvrir::{compter, ouvrir};
use crate::rendre::{fils_pour, rendre_page};
use crate::repartir::repartir;
use crate::{Bilan, Infos, Suivi};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Niveau {
    SansPerte,
    Leger,
    Recommande,
    Extreme,
}

impl Niveau {
    /// Échelle de rendu et qualité JPEG, ou `None` si le texte est conservé.
    fn image(self) -> Option<(f32, u8)> {
        match self {
            Niveau::SansPerte => None,
            Niveau::Leger => Some((2.0, 82)),
            Niveau::Recommande => Some((1.5, 65)),
            Niveau::Extreme => Some((1.0, 45)),
        }
    }
}

/// La sortie peut être plus lourde que l'original : l'interface garde alors ce dernier.
pub fn compresser(fichier: &Path, niveau: Niveau, suivi: Suivi) -> Resultat<Bilan> {
    let doc = ouvrir(fichier)?;
    let pages = compter(&doc)?;
    let octets = match niveau.image() {
        None => enregistrer_leger(&doc)?,
        Some((echelle, qualite)) => {
            let fils = fils_pour(&doc, &(0..pages).collect::<Vec<_>>(), echelle)?;
            drop(doc);
            let images = repartir(pages, fils, suivi, || ouvrir(fichier), |doc, i| {
                let page = rendre_page(doc, i, echelle)?;
                Ok(PageImage {
                    jpeg: page.image.jpeg(qualite)?,
                    pixels: (page.image.largeur, page.image.hauteur),
                    points: page.points,
                })
            })?;
            pdf_d_images(&images)?
        }
    };
    Ok(Bilan { sorties: vec![octets.into()], infos: Infos { pages, ..Default::default() } })
}
