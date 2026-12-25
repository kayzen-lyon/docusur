//! Fusion, division et extraction : des pages sont recopiées dans un nouveau
//! document, avec leurs ressources, liens et annotations.

use std::collections::btree_map::Entry;
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use mupdf::pdf::{PdfDocument, PdfObject};
use mupdf::Size;
use serde::{Deserialize, Serialize};

use crate::enregistrer::enregistrer;
use crate::erreur::{Code, Erreur, Resultat};
use crate::ouvrir::{choisir, compter, ouvrir_sans_protection};
use crate::repartir::{coeurs, repartir};
use crate::{Bilan, Infos, Sortie, Suivi};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Separateur {
    Aucune,
    Blanche,
    /// Chaque document commence sur une page impaire.
    RectoVerso,
}

/// Attributs qu'une page peut hériter de l'arbre des pages.
const HERITES: [&str; 4] = ["Resources", "MediaBox", "CropBox", "Rotate"];

/// Document source dont les pages ont été détachées de leur arbre. Une page
/// recopiée peut en désigner une autre (lien interne, annotation) : sans cette
/// précaution, tout le document suivrait.
pub(crate) struct Source {
    doc: PdfDocument,
    /// Pour chaque page : l'objet que les liens désignent, et son contenu.
    pages: Vec<(PdfObject, PdfObject)>,
}

impl Source {
    pub(crate) fn preparer(fichier: &Path) -> Resultat<Self> {
        let doc = ouvrir_sans_protection(fichier)?;
        let total = compter(&doc)?;
        let mut pages = Vec::with_capacity(total);
        for i in 0..total {
            let page = doc.find_page(i as i32)?;
            let mut contenu = page.copy_dict()?;
            for cle in HERITES {
                if let Some(valeur) = page.get_dict_inheritable(cle)? {
                    contenu.dict_put(cle, valeur)?;
                }
            }
            contenu.dict_delete("Parent")?;
            pages.push((page, contenu));
        }
        // Vidées seulement maintenant : le parcours de l'arbre est terminé.
        for (page, _) in &mut pages {
            vider(page)?;
        }
        Ok(Self { doc, pages })
    }

    /// Ajoute les pages choisies à la fin de `cible`. Les autres restent vides :
    /// un lien vers une page absente ne mène nulle part, et ne l'emporte pas.
    pub(crate) fn copier_vers(&self, cible: &mut PdfDocument, choix: &[usize]) -> Resultat<()> {
        let mut greffe = cible.new_graft_map()?;
        // Les pages d'abord, vides : quand chacune renvoie à la suivante, MuPDF
        // suivrait sinon toute la chaîne et dépasserait sa profondeur maximale.
        let mut copies = BTreeMap::new();
        for &i in choix {
            if let Entry::Vacant(place) = copies.entry(i) {
                place.insert(greffe.graft_object(&self.pages[i].0)?);
            }
        }
        for (&i, copie) in &mut copies {
            let contenu = &self.pages[i].1;
            detacher_champs(contenu)?;
            remplir(copie, &greffe.graft_object(contenu)?)?;
        }
        let mut deja = HashSet::new();
        for &i in choix {
            let page = &copies[&i];
            // Une page demandée deux fois a besoin de deux objets distincts.
            let page = if deja.insert(i) { page.try_clone()? } else { cible.add_object(&page.copy_dict()?)? };
            cible.insert_page(cible.page_count()?, &page)?;
        }
        Ok(())
    }
}

/// Attributs qu'un champ de formulaire peut hériter de ses parents.
const HERITES_CHAMP: [&str; 9] = ["FT", "Ff", "V", "DV", "DA", "Q", "MaxLen", "Opt", "T"];

/// Un champ mène, par son parent, à ceux des autres pages et à leurs réponses.
/// On le rend autonome avant de le recopier.
fn detacher_champs(page: &PdfObject) -> Resultat<()> {
    let Some(annotations) = page.get_dict("Annots")? else { return Ok(()) };
    if !annotations.is_array()? {
        return Ok(());
    }
    for i in 0..annotations.len()? as i32 {
        let Some(mut champ) = annotations.get_array(i)? else { continue };
        if !champ.is_dict()? || !est_nomme(&champ, "Subtype", &["Widget"])? {
            continue;
        }
        for cle in HERITES_CHAMP {
            if let Some(valeur) = champ.get_dict_inheritable(cle)? {
                champ.dict_put(cle, valeur)?;
            }
        }
        champ.dict_delete("Parent")?;
        // Une action peut désigner d'autres champs ; seuls les liens restent utiles.
        champ.dict_delete("AA")?;
        if let Some(mut action) = champ.get_dict("A")? {
            if action.is_dict()? && est_nomme(&action, "S", &["URI", "GoTo"])? {
                action.dict_delete("Next")?;
            } else {
                champ.dict_delete("A")?;
            }
        }
    }
    Ok(())
}

fn est_nomme(dictionnaire: &PdfObject, cle: &str, noms: &[&str]) -> Resultat<bool> {
    let Some(valeur) = dictionnaire.get_dict(cle)? else { return Ok(false) };
    Ok(valeur.is_name()? && noms.iter().any(|n| valeur.as_name().is_ok_and(|v| v == n.as_bytes())))
}

fn vider(dictionnaire: &mut PdfObject) -> Resultat<()> {
    while dictionnaire.dict_len()? > 0 {
        let Some(cle) = dictionnaire.get_dict_key(0)? else { break };
        dictionnaire.dict_delete(cle)?;
    }
    Ok(())
}

fn remplir(cible: &mut PdfObject, contenu: &PdfObject) -> Resultat<()> {
    for i in 0..contenu.dict_len()? as i32 {
        if let (Some(cle), Some(valeur)) = (contenu.get_dict_key(i)?, contenu.get_dict_val(i)?) {
            cible.dict_put(cle, valeur)?;
        }
    }
    Ok(())
}

pub fn decouper(fichier: &Path, groupes: &[Vec<usize>], suivi: Suivi) -> Resultat<Bilan> {
    let total = compter(&ouvrir_sans_protection(fichier)?)?;
    if groupes.is_empty() || groupes.iter().any(Vec::is_empty) {
        return Err(Erreur::new(Code::PageInconnue, "Aucune page choisie."));
    }
    for groupe in groupes {
        choisir(groupe, total)?;
    }
    let sorties = repartir(groupes.len(), coeurs().min(8), suivi, || Source::preparer(fichier), |source, g| {
        let mut partie = PdfDocument::new();
        source.copier_vers(&mut partie, &groupes[g])?;
        Ok(Sortie::from(enregistrer(&partie)?))
    })?;
    Ok(Bilan { sorties, infos: Infos { pages: total, ..Default::default() } })
}

pub fn fusionner(
    fichiers: &[PathBuf],
    separateur: Separateur,
    signets: Option<&[String]>,
    suivi: Suivi,
) -> Resultat<Bilan> {
    let mut tout = PdfDocument::new();
    let mut debuts = Vec::with_capacity(fichiers.len());
    let mut blanches = 0;
    for (rang, fichier) in fichiers.iter().enumerate() {
        let source = Source::preparer(fichier).map_err(|e| e.du_fichier(rang))?;
        debuts.push(tout.page_count()?);
        let toutes: Vec<usize> = (0..source.pages.len()).collect();
        source.copier_vers(&mut tout, &toutes).map_err(|e| e.du_fichier(rang))?;
        let nombre = tout.page_count()?;
        let blanche = match separateur {
            Separateur::Aucune => false,
            Separateur::Blanche => true,
            Separateur::RectoVerso => nombre % 2 == 1,
        };
        if blanche && rang + 1 < fichiers.len() {
            let taille = taille_affichee(&tout, nombre - 1)?;
            tout.new_page(taille)?;
            blanches += 1;
        }
        drop(source.doc);
        suivi(rang + 1, fichiers.len());
    }
    if let Some(titres) = signets {
        poser_signets(&mut tout, titres, &debuts)?;
    }
    let pages = compter(&tout)?;
    Ok(Bilan {
        sorties: vec![enregistrer(&tout)?.into()],
        infos: Infos { pages, blanches, ..Default::default() },
    })
}

fn taille_affichee(doc: &PdfDocument, page: i32) -> Resultat<Size> {
    let cadre = doc.load_page(page)?.bounds()?;
    Ok(Size { width: cadre.x1 - cadre.x0, height: cadre.y1 - cadre.y0 })
}

/// Un signet par document fusionné, vers sa première page.
fn poser_signets(doc: &mut PdfDocument, titres: &[String], debuts: &[i32]) -> Resultat<()> {
    let modele = doc.new_dict()?;
    let mut racine = doc.add_object(&modele)?;
    let mut entrees = Vec::new();
    for (titre, debut) in titres.iter().zip(debuts) {
        let mut destination = doc.new_array()?;
        destination.array_push(doc.find_page(*debut)?)?;
        destination.array_push(doc.new_name("Fit")?)?;
        let mut entree = doc.new_dict()?;
        entree.dict_put("Title", doc.new_string(titre)?)?;
        entree.dict_put("Parent", racine.try_clone()?)?;
        entree.dict_put("Dest", destination)?;
        entrees.push(doc.add_object(&entree)?);
    }
    let (Some(premiere), Some(derniere)) = (entrees.first(), entrees.last()) else {
        return Ok(());
    };
    racine.dict_put("Type", doc.new_name("Outlines")?)?;
    racine.dict_put("First", premiere.try_clone()?)?;
    racine.dict_put("Last", derniere.try_clone()?)?;
    racine.dict_put("Count", doc.new_int(entrees.len() as i32)?)?;
    for i in 1..entrees.len() {
        let (avant, apres) = (entrees[i - 1].try_clone()?, entrees[i].try_clone()?);
        entrees[i].dict_put("Prev", avant)?;
        entrees[i - 1].dict_put("Next", apres)?;
    }
    let mut catalogue = doc.catalog()?;
    catalogue.dict_put("Outlines", racine)?;
    catalogue.dict_put("PageMode", doc.new_name("UseOutlines")?)?;
    Ok(())
}
