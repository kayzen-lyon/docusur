//! Mesure le moteur sur un document : `cargo run --release --example mesure -- doc.pdf [dossier de sortie] [langues]`.

use std::path::{Path, PathBuf};
use std::time::Instant;

use moteur::lancer::{Controle, Lanceur};
use moteur::{Bilan, Demande, Format, Niveau, Separateur};

fn main() {
    let arguments: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).collect();
    let programme = std::env::current_exe().unwrap().parent().unwrap().parent().unwrap().join("moteur-pdf.exe");
    let lanceur = Lanceur::new(programme);
    let fichier = arguments[0].clone();
    let lancer = |demande: &Demande| lanceur.executer(demande, &Controle::default(), &|_, _| ()).unwrap();
    let pages = lancer(&Demande::Compter { fichier: fichier.clone() }).infos.pages;
    let demandes = [
        ("compter", Demande::Compter { fichier: fichier.clone() }),
        ("compresser-sans-perte", Demande::Compresser { fichier: fichier.clone(), niveau: Niveau::SansPerte }),
        ("compresser-image", Demande::Compresser { fichier: fichier.clone(), niveau: Niveau::Recommande }),
        ("fusionner", Demande::Fusionner { fichiers: vec![fichier.clone(); 3], separateur: Separateur::Aucune, signets: None }),
        ("diviser", Demande::Decouper { fichier: fichier.clone(), groupes: (0..pages).map(|p| vec![p]).collect() }),
        ("extraire", Demande::Decouper { fichier: fichier.clone(), groupes: vec![(0..pages).step_by(2).collect()] }),
        ("jpg", Demande::Rendre { fichier: fichier.clone(), pages: vec![], ppp: 150.0, format: Format::Jpg, qualite: 90 }),
        ("png", Demande::Rendre { fichier: fichier.clone(), pages: vec![], ppp: 150.0, format: Format::Png, qualite: 90 }),
    ];
    for (nom, demande) in &demandes {
        let debut = Instant::now();
        montrer(nom, debut, &lancer(demande), arguments.get(1));
    }
    if let (Some(sortie), Some(langues)) = (arguments.get(1), arguments.get(2)) {
        let debut = Instant::now();
        let bilan = lanceur.ocr(&fichier, &[], langues, sortie, &Controle::default(), &|_, _| ()).unwrap();
        std::fs::write(sortie.join("ocr.txt"), bilan.infos.textes.join("\n")).unwrap();
        montrer("ocr", debut, &bilan, Some(sortie));
    }
}

fn montrer(nom: &str, debut: Instant, bilan: &Bilan, sortie: Option<&PathBuf>) {
    let duree = debut.elapsed().as_millis();
    let taille: usize = bilan.sorties.iter().map(|s| s.octets.len()).sum();
    println!("{nom:24} {duree:6} ms  {:4} fichier(s)  {:8} Ko", bilan.sorties.len(), taille / 1024);
    if let (Some(dossier), Some(premier)) = (sortie, bilan.sorties.first()) {
        let _ = std::fs::write(Path::new(dossier).join(nom), &premier.octets);
    }
}
