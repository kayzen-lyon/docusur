//! Contrôles sur de vrais fichiers : sains, abîmés, protégés.

use std::path::PathBuf;

use moteur::{executer, Bilan, Code, Demande, Erreur, Format, Niveau, Separateur};
use mupdf::pdf::PdfDocument;

fn fichier(nom: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(nom)
}

fn faire(demande: Demande) -> Result<Bilan, Erreur> {
    executer(demande, &|_, _| ())
}

fn ouvrir(octets: &[u8]) -> PdfDocument {
    PdfDocument::from_bytes(octets).unwrap()
}

fn textes(doc: &PdfDocument) -> Vec<String> {
    (0..doc.page_count().unwrap())
        .map(|i| doc.load_page(i).unwrap().text(Default::default()).unwrap())
        .collect()
}

fn decouper(nom: &str, groupes: Vec<Vec<usize>>) -> Result<Bilan, Erreur> {
    faire(Demande::Decouper { fichier: fichier(nom), groupes })
}

fn fusionner(noms: &[&str], separateur: Separateur, signets: Option<Vec<String>>) -> Result<Bilan, Erreur> {
    faire(Demande::Fusionner { fichiers: noms.iter().map(|n| fichier(n)).collect(), separateur, signets })
}

#[test]
fn les_fichiers_refuses_disent_pourquoi() {
    let compter = |nom| faire(Demande::Compter { fichier: fichier(nom) });
    assert_eq!(compter("quatre-pages.pdf").unwrap().infos.pages, 4);
    assert_eq!(compter("mot-de-passe.pdf").unwrap_err().code, Code::Protege);
    assert_eq!(compter("pas-un-pdf.pdf").unwrap_err().code, Code::Illisible);
    assert_eq!(compter("absent.pdf").unwrap_err().code, Code::Illisible);
    // Lisible, mais recopier ses pages lèverait ses restrictions.
    assert_eq!(compter("restrictions.pdf").unwrap().infos.pages, 4);
    assert_eq!(decouper("restrictions.pdf", vec![vec![0]]).unwrap_err().code, Code::Protege);
    let erreur = fusionner(&["quatre-pages.pdf", "restrictions.pdf"], Separateur::Aucune, None).unwrap_err();
    assert_eq!((erreur.code, erreur.fichier), (Code::Protege, Some(1)));
}

#[test]
fn un_fichier_tronque_est_repare_ou_refuse_sans_arret() {
    match faire(Demande::Compresser { fichier: fichier("tronque.pdf"), niveau: Niveau::SansPerte }) {
        Ok(bilan) => assert!(ouvrir(&bilan.sorties[0].octets).page_count().unwrap() > 0),
        Err(erreur) => assert!(matches!(erreur.code, Code::Illisible | Code::SansPage), "{erreur:?}"),
    }
}

#[test]
fn compresser_sans_perte_garde_tout() {
    let source = std::fs::read(fichier("quatre-pages.pdf")).unwrap();
    let bilan = faire(Demande::Compresser { fichier: fichier("quatre-pages.pdf"), niveau: Niveau::SansPerte }).unwrap();
    let (avant, apres) = (ouvrir(&source), ouvrir(&bilan.sorties[0].octets));
    assert_eq!(textes(&avant), textes(&apres));
    assert!(apres.has_acro_form().unwrap());
    assert_eq!(apres.load_page(0).unwrap().links().unwrap().count(), 2);
}

#[test]
fn compresser_sans_perte_garde_le_chiffrement() {
    let bilan = faire(Demande::Compresser { fichier: fichier("restrictions.pdf"), niveau: Niveau::SansPerte }).unwrap();
    let doc = ouvrir(&bilan.sorties[0].octets);
    assert!(doc.trailer().unwrap().get_dict("Encrypt").unwrap().is_some());
}

#[test]
fn compresser_en_images_garde_les_dimensions() {
    let bilan = faire(Demande::Compresser { fichier: fichier("quatre-pages.pdf"), niveau: Niveau::Recommande }).unwrap();
    let doc = ouvrir(&bilan.sorties[0].octets);
    let tailles: Vec<_> = (0..4)
        .map(|i| doc.load_page(i).unwrap().bounds().unwrap())
        .map(|r| (r.x1.round() as i32, r.y1.round() as i32))
        .collect();
    // La troisième page est pivotée d'un quart de tour.
    assert_eq!(tailles, [(595, 842), (595, 842), (842, 595), (842, 595)]);
}

#[test]
fn diviser_n_emporte_pas_les_autres_pages() {
    let bilan = decouper("quatre-pages.pdf", vec![vec![0], vec![1, 2], vec![3]]).unwrap();
    let docs: Vec<_> = bilan.sorties.iter().map(|s| ouvrir(&s.octets)).collect();
    assert_eq!(docs.iter().map(|d| d.page_count().unwrap()).collect::<Vec<_>>(), [1, 2, 1]);
    assert!(textes(&docs[0])[0].contains("Page 1") && textes(&docs[2])[0].contains("Page 4"));
    // La page 1 a un lien vers la page 3 : il ne doit rien rester de celle-ci.
    let nombre = docs[0].count_objects().unwrap();
    let pages_pleines = (1..nombre as i32)
        .filter_map(|n| docs[0].xref_object(n).ok().flatten())
        .filter(|o| o.is_dict().unwrap() && o.get_dict("MediaBox").unwrap().is_some_and(|b| !b.is_null().unwrap()))
        .count();
    assert_eq!(pages_pleines, 1);
}

#[test]
fn extraire_dans_le_desordre_et_en_double() {
    let bilan = decouper("quatre-pages.pdf", vec![vec![2, 0, 2]]).unwrap();
    let doc = ouvrir(&bilan.sorties[0].octets);
    let textes = textes(&doc);
    assert!(textes[0].contains("Page 3") && textes[1].contains("Page 1") && textes[2].contains("Page 3"));
    assert_eq!(doc.load_pdf_page(0).unwrap().rotation().unwrap(), 90);
    // Le lien interne de la page 1 mène à la page 3, désormais première.
    let lien = doc.load_page(1).unwrap().links().unwrap().find_map(|l| l.dest).unwrap();
    assert_eq!(lien.loc.page_number, 0);
}

#[test]
fn page_absente_refusee() {
    assert_eq!(decouper("quatre-pages.pdf", vec![vec![4]]).unwrap_err().code, Code::PageInconnue);
    assert_eq!(decouper("quatre-pages.pdf", vec![vec![]]).unwrap_err().code, Code::PageInconnue);
}

#[test]
fn fusionner_avec_signets_et_pages_blanches() {
    let titres = Some(vec!["Été 2026".to_owned(), "Deuxième".to_owned()]);
    let bilan = fusionner(&["quatre-pages.pdf", "quatre-pages.pdf"], Separateur::Blanche, titres).unwrap();
    let doc = ouvrir(&bilan.sorties[0].octets);
    assert_eq!((doc.page_count().unwrap(), bilan.infos.blanches), (9, 1));
    let plan = doc.outlines().unwrap();
    assert_eq!(plan.iter().map(|s| s.title.as_str()).collect::<Vec<_>>(), ["Été 2026", "Deuxième"]);
    assert_eq!(plan[1].dest.as_ref().unwrap().loc.page_number, 5);
    // Les liens du second document mènent dans le second document.
    let lien = doc.load_page(5).unwrap().links().unwrap().find_map(|l| l.dest).unwrap();
    assert_eq!(lien.loc.page_number, 7);
}

#[test]
fn recto_verso_ne_complete_que_les_documents_impairs() {
    let bilan = fusionner(&["quatre-pages.pdf", "quatre-pages.pdf"], Separateur::RectoVerso, None).unwrap();
    assert_eq!((bilan.infos.pages, bilan.infos.blanches), (8, 0));
}

#[test]
fn rendre_en_images() {
    let rendre = |format| {
        faire(Demande::Rendre { fichier: fichier("quatre-pages.pdf"), pages: vec![0, 2], ppp: 72.0, format, qualite: 90 }).unwrap()
    };
    let (jpg, png) = (rendre(Format::Jpg), rendre(Format::Png));
    assert_eq!(jpg.infos.traitees, [0, 2]);
    assert!(jpg.sorties.iter().all(|s| s.octets.starts_with(&[0xFF, 0xD8]) && s.vignette.is_some()));
    let lecteur = png::Decoder::new(std::io::Cursor::new(&png.sorties[1].octets)).read_info().unwrap();
    assert_eq!((lecteur.info().width, lecteur.info().height), (842, 595));
}

#[test]
fn censurer_supprime_le_texte_du_fichier() {
    let censurer = |terme: &str| {
        faire(Demande::Censurer { fichier: fichier("quatre-pages.pdf"), termes: vec![terme.into()] })
    };
    let bilan = censurer("secret-42").unwrap();
    assert_eq!((bilan.infos.occurrences, bilan.infos.incomplet), (4, false));
    let doc = ouvrir(&bilan.sorties[0].octets);
    assert!(textes(&doc).iter().all(|t| !t.contains("SECRET") && t.contains("Contact")));
    // Ni dans une page, ni dans un objet oublié du fichier.
    for n in 1..doc.count_objects().unwrap() as i32 {
        let flux = doc.xref_stream(n).unwrap_or_default();
        assert!(!String::from_utf8_lossy(&flux).contains("SECRET"), "objet {n}");
    }
    assert_eq!(censurer("introuvable").unwrap_err().code, Code::AucuneOccurrence);
}

#[test]
fn censurer_trouve_un_mot_coupe_en_fin_de_ligne() {
    let bilan = faire(Demande::Censurer { fichier: fichier("mot-coupe.pdf"), termes: vec!["confidentiel".into()] }).unwrap();
    assert_eq!(bilan.infos.occurrences, 2);
    let texte = textes(&ouvrir(&bilan.sorties[0].octets)).concat();
    assert!(!texte.contains("confiden") && !texte.contains("tiel") && texte.contains("Dossier"), "{texte}");
}

#[test]
fn extraire_n_emporte_pas_les_reponses_des_autres_pages() {
    let bilan = decouper("formulaire.pdf", vec![vec![0]]).unwrap();
    let doc = ouvrir(&bilan.sorties[0].octets);
    let champs = (1..doc.count_objects().unwrap() as i32)
        .filter_map(|n| doc.xref_object(n).ok().flatten())
        .map(|o| o.to_string())
        .collect::<String>();
    assert!(champs.contains("REPONSE-UN"), "{champs}");
    assert!(!champs.contains("REPONSE-DEUX"), "{champs}");
}

#[test]
fn les_pages_liees_en_chaine_sont_toutes_copiees() {
    // Chacune des 150 pages renvoie à la suivante.
    let lien = |doc: &PdfDocument, page| {
        doc.load_page(page).unwrap().links().unwrap().find_map(|l| l.dest).unwrap().loc.page_number
    };
    let pages = |octets: &[u8]| {
        let doc = ouvrir(octets);
        let textes = textes(&doc);
        assert!(textes.iter().all(|t| t.contains("Page ")));
        doc
    };
    let extrait = decouper("liens-en-chaine.pdf", vec![(0..150).collect()]).unwrap();
    let doc = pages(&extrait.sorties[0].octets);
    assert_eq!((doc.page_count().unwrap(), lien(&doc, 0), lien(&doc, 148)), (150, 1, 149));

    let ensemble = fusionner(&["liens-en-chaine.pdf", "liens-en-chaine.pdf"], Separateur::Aucune, None).unwrap();
    let doc = pages(&ensemble.sorties[0].octets);
    assert_eq!((doc.page_count().unwrap(), lien(&doc, 150)), (300, 151));
}
