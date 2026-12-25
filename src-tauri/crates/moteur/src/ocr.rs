//! Reconnaissance de texte (Tesseract, inclus dans MuPDF), en deux temps.
//!
//! 1. [`reconnaitre`] lit quelques pages et rend un « calque » : un PDF qui ne
//!    contient que le texte reconnu, invisible et à sa place. Tesseract
//!    n'accepte qu'un fil par processus : l'application en lance plusieurs.
//! 2. [`assembler`] pose les calques sur les pages d'origine, qui gardent ainsi
//!    toute leur qualité.

use std::path::{Path, PathBuf};

use mupdf::pdf::{PdfDocument, PdfObject, PdfPage};
use mupdf::text_page::TextBlockType;
use mupdf::{Buffer, DocumentWriter, Matrix, Rect, TextPageFlags};

use crate::assembler::Source;
use crate::enregistrer::enregistrer;
use crate::erreur::{Code, Erreur, Resultat};
use crate::images::{pdf_d_images, PageImage};
use crate::ouvrir::{choisir, compter, ouvrir, ouvrir_sans_protection};
use crate::rendre::{depasse, rendre_page};
use crate::{Bilan, Infos, Suivi};

/// 144 ppp, comme le site.
const ECHELLE: f32 = 2.0;
/// Part de la page couverte par une image à partir de laquelle c'est un scan.
const PART_NUMERISEE: f32 = 0.5;
const POLICE: &str = "DocusurOcr";

enum Etat {
    /// Page de texte : rien à reconnaître.
    DejaLisible,
    /// Aucun texte : le calque suffit.
    Muette,
    /// Scan portant déjà du texte (tampon, reconnaissance antérieure) : la page
    /// est remise à plat, sinon son texte apparaîtrait deux fois.
    Mixte,
}

fn examiner(page: &PdfPage) -> Resultat<Etat> {
    let contenu = page.to_text_page(TextPageFlags::PRESERVE_IMAGES)?;
    if contenu.to_text()?.trim().is_empty() {
        return Ok(Etat::Muette);
    }
    let surface = |r: Rect| (r.x1 - r.x0).max(0.0) * (r.y1 - r.y0).max(0.0);
    let entiere = surface(page.bounds()?);
    // Beaucoup de scanners découpent la page en bandes : on additionne.
    let images: f32 = contenu
        .blocks()
        .filter(|bloc| bloc.r#type() == TextBlockType::Image)
        .map(|bloc| surface(bloc.bounds()).min(entiere))
        .sum();
    Ok(if images >= entiere * PART_NUMERISEE { Etat::Mixte } else { Etat::DejaLisible })
}

/// Fichier de travail du moteur de reconnaissance. Il est créé avant que le
/// processus ne perde le droit d'écrire (voir `processus::restreindre`).
pub struct Brouillon {
    chemin: PathBuf,
    ecrivain: DocumentWriter,
}

impl Brouillon {
    pub fn creer(chemin: &Path, langues: &Path) -> Resultat<Self> {
        let (Some(sortie), Some(dossier)) = (chemin.to_str(), langues.to_str()) else {
            return Err(Erreur::new(Code::Interne, "Chemin de travail illisible."));
        };
        // Les options sont séparées par des virgules.
        if dossier.contains(',') {
            return Err(Erreur::new(Code::Interne, "Dossier des langues inutilisable."));
        }
        let options = format!(
            "compression=flate,resolution={},ocr-language=fra+eng,ocr-datadir={dossier}",
            ECHELLE * 72.0,
        );
        Ok(Self { chemin: chemin.to_owned(), ecrivain: DocumentWriter::with_ocr(sortie, &options)? })
    }
}

pub fn reconnaitre(fichier: &Path, pages: &[usize], brouillon: Brouillon, suivi: Suivi) -> Resultat<Bilan> {
    let doc = ouvrir(fichier)?;
    let traitees = choisir(pages, compter(&doc)?)?;
    let Brouillon { chemin, mut ecrivain } = brouillon;
    let mut textes = Vec::with_capacity(traitees.len());
    for (rang, &i) in traitees.iter().enumerate() {
        let page = doc.load_pdf_page(i as i32)?;
        let cadre = page.bounds()?;
        if depasse(cadre, ECHELLE) {
            return Err(Erreur::new(Code::Interne, "Page trop grande pour la reconnaissance."));
        }
        let lisible = matches!(examiner(&page)?, Etat::DejaLisible);
        let appareil = ecrivain.begin_page(cadre)?;
        if lisible {
            textes.push(Some(page.text(Default::default())?));
        } else {
            page.run(&appareil, &Matrix::IDENTITY)?;
            textes.push(None);
        }
        ecrivain.end_page(appareil)?;
        suivi(rang + 1, traitees.len());
    }
    drop(ecrivain);

    let calque = ouvrir(&chemin)?;
    let mut infos = Infos { traitees, ..Default::default() };
    for (rang, texte) in textes.into_iter().enumerate() {
        let page = calque.load_pdf_page(rang as i32)?;
        infos.textes.push(match texte {
            Some(texte) => texte,
            None => page.text(Default::default())?,
        });
        alleger(&calque, &page)?;
    }
    Ok(Bilan { sorties: vec![enregistrer(&calque)?.into()], infos })
}

/// Ne garde du calque que son texte : l'image de la page est retirée.
fn alleger(calque: &PdfDocument, page: &PdfPage) -> Resultat<()> {
    let Some(mut contenu) = page.contents()? else { return Ok(()) };
    let octets = contenu.read_stream()?;
    let debut = octets.windows(4).position(|f| f == b"\nBT\n").map_or(octets.len(), |p| p + 1);
    let texte = remplacer(&octets[debut..], b"/F0 ", format!("/{POLICE} ").as_bytes());
    contenu.write_stream_buffer(&Buffer::from_bytes(&texte)?)?;
    let mut polices = calque.new_dict()?;
    if let Some(police) = page.resources()?.get_dict("Font")?.and_then(|f| f.get_dict("F0").transpose()).transpose()? {
        polices.dict_put(POLICE, police)?;
    }
    let mut ressources = calque.new_dict()?;
    ressources.dict_put("Font", polices)?;
    page.object().dict_put("Resources", ressources)?;
    Ok(())
}

fn remplacer(octets: &[u8], avant: &[u8], apres: &[u8]) -> Vec<u8> {
    let mut sortie = Vec::with_capacity(octets.len() + 256);
    let mut i = 0;
    while i < octets.len() {
        if octets[i..].starts_with(avant) {
            sortie.extend_from_slice(apres);
            i += avant.len();
        } else {
            sortie.push(octets[i]);
            i += 1;
        }
    }
    sortie
}

/// `calques` couvrent `pages` dans l'ordre, sans trou.
pub fn assembler(fichier: &Path, pages: &[usize], calques: &[PathBuf], suivi: Suivi) -> Resultat<Bilan> {
    let doc = ouvrir_sans_protection(fichier)?;
    let total = compter(&doc)?;
    let traitees = choisir(pages, total)?;
    let etats = traitees
        .iter()
        .map(|&i| examiner(&doc.load_pdf_page(i as i32)?))
        .collect::<Resultat<Vec<_>>>()?;
    let mut sortie = PdfDocument::new();
    Source::preparer(fichier)?.copier_vers(&mut sortie, &traitees)?;
    for (rang, etat) in etats.iter().enumerate() {
        if matches!(etat, Etat::Mixte) {
            mettre_a_plat(&doc, traitees[rang], &mut sortie, rang)?;
        }
    }
    let mut rang = 0;
    for chemin in calques {
        let calque = ouvrir(chemin)?;
        let mut greffe = sortie.new_graft_map()?;
        for i in 0..compter(&calque)? {
            if rang < etats.len() && !matches!(etats[rang], Etat::DejaLisible) {
                let feuille = calque.load_pdf_page(i as i32)?;
                let police = feuille.resources()?.get_dict("Font")?.and_then(|f| f.get_dict(POLICE).transpose()).transpose()?;
                if let (Some(police), Some(contenu)) = (police, feuille.contents()?) {
                    poser(&mut sortie, rang, &contenu.read_stream()?, greffe.graft_object(&police)?)?;
                }
            }
            rang += 1;
            suivi(rang, traitees.len());
        }
    }
    if rang != traitees.len() {
        return Err(Erreur::new(Code::Interne, "La reconnaissance est incomplète."));
    }
    let deja = etats.iter().filter(|e| matches!(e, Etat::DejaLisible)).count();
    Ok(Bilan {
        sorties: vec![enregistrer(&sortie)?.into()],
        infos: Infos { pages: total, traitees, lisibles: deja, ..Default::default() },
    })
}

/// Remplace une page par son image, comme le fait le site.
fn mettre_a_plat(source: &PdfDocument, page: usize, sortie: &mut PdfDocument, rang: usize) -> Resultat<()> {
    let rendue = rendre_page(source, page, ECHELLE)?;
    let image = PageImage {
        jpeg: rendue.image.jpeg(85)?,
        pixels: (rendue.image.largeur, rendue.image.hauteur),
        points: rendue.points,
    };
    let plat = PdfDocument::from_bytes(&pdf_d_images(&[image])?)?;
    let mut objet = plat.find_page(0)?;
    objet.dict_delete("Parent")?;
    let copie = sortie.graft_object(&objet)?;
    sortie.delete_page(rang as i32)?;
    sortie.insert_page(rang as i32, &copie)?;
    Ok(())
}

/// Ajoute le texte invisible par-dessus le contenu de la page.
fn poser(doc: &mut PdfDocument, rang: usize, texte: &[u8], police: PdfObject) -> Resultat<()> {
    let page = doc.load_pdf_page(rang as i32)?;
    let cadre = page.bounds()?;
    // Le calque est dans le repère de la page affichée, vertical vers le haut ;
    // la page peut être pivotée ou rognée.
    let retour = page.ctm()?.invert().ok_or_else(|| Erreur::new(Code::Interne, "Page sans dimensions."))?;
    let mut m = Matrix::new(1.0, 0.0, 0.0, -1.0, 0.0, cadre.y1 - cadre.y0);
    m.concat(retour);
    let mut fin = format!("\nQ\nq {} {} {} {} {} {} cm\n", m.a, m.b, m.c, m.d, m.e, m.f).into_bytes();
    fin.extend_from_slice(texte);
    fin.extend_from_slice(b"\nQ\n");

    let mut contenus = doc.new_array()?;
    contenus.array_push(doc.add_stream(&Buffer::from_bytes(b"q\n")?, None, false)?)?;
    if let Some(ancien) = page.contents()? {
        if ancien.is_array()? {
            for i in 0..ancien.len()? as i32 {
                if let Some(partie) = ancien.get_array(i)? {
                    contenus.array_push(partie)?;
                }
            }
        } else {
            contenus.array_push(ancien)?;
        }
    }
    contenus.array_push(doc.add_stream(&Buffer::from_bytes(&fin)?, None, false)?)?;

    // Copies : un dictionnaire de ressources est souvent commun à plusieurs pages.
    let mut ressources = page.resources()?.copy_dict()?;
    let mut polices = match ressources.get_dict("Font")? {
        Some(polices) if polices.is_dict()? => polices.copy_dict()?,
        _ => doc.new_dict()?,
    };
    polices.dict_put(POLICE, police)?;
    ressources.dict_put("Font", polices)?;
    let mut objet = page.object();
    objet.dict_put("Resources", ressources)?;
    objet.dict_put("Contents", contenus)?;
    Ok(())
}
