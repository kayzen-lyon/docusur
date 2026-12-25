//! Le moteur dans son propre processus, comme dans l'application.

use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use moteur::lancer::{Controle, Lanceur};
use moteur::{Code, Demande, Format, Niveau};

fn lanceur() -> Lanceur {
    Lanceur::new(env!("CARGO_BIN_EXE_moteur-pdf"))
}

fn fichier(nom: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(nom)
}

#[test]
fn rend_les_memes_resultats_qu_en_direct() {
    let demande = Demande::Compresser { fichier: fichier("quatre-pages.pdf"), niveau: Niveau::Recommande };
    let vues = AtomicUsize::new(0);
    let bilan = lanceur()
        .executer(&demande, &Controle::default(), &|_, _| { vues.fetch_add(1, Ordering::Relaxed); })
        .unwrap();
    let direct = moteur::executer(demande, &|_, _| ()).unwrap();
    assert_eq!(bilan.sorties[0].octets, direct.sorties[0].octets);
    assert_eq!(vues.into_inner(), 4);
}

#[test]
fn les_refus_traversent_le_processus() {
    let demande = Demande::Compter { fichier: fichier("mot-de-passe.pdf") };
    let erreur = lanceur().executer(&demande, &Controle::default(), &|_, _| ()).unwrap_err();
    assert_eq!(erreur.code, Code::Protege);
}

#[test]
fn annuler_arrete_vraiment() {
    // Des milliers de pages à rendre en 600 ppp : plusieurs minutes de travail.
    let pages = [0, 1, 2, 3].repeat(1000);
    let demande = Demande::Rendre { fichier: fichier("quatre-pages.pdf"), pages, ppp: 600.0, format: Format::Png, qualite: 90 };
    let controle = Controle::default();
    let debut = Instant::now();
    std::thread::scope(|portee| {
        portee.spawn(|| {
            std::thread::sleep(Duration::from_millis(400));
            controle.annuler();
        });
        assert!(lanceur().executer(&demande, &controle, &|_, _| ()).is_err());
    });
    assert!(controle.est_annule() && debut.elapsed() < Duration::from_secs(5));
}

#[test]
#[cfg(windows)]
fn le_moteur_ne_peut_pas_ecrire_chez_l_utilisateur() {
    // Un chemin de brouillon est le seul endroit où le moteur écrit, et avant
    // d'être restreint : une demande ordinaire ne laisse aucune trace.
    let programme = env!("CARGO_BIN_EXE_moteur-pdf");
    let etat = std::process::Command::new(programme).env("MOTEUR_ESSAI_ECRITURE", "1").status().unwrap();
    assert_eq!(etat.code(), Some(0), "le processus restreint a pu créer un fichier");
}

#[test]
fn un_moteur_lance_d_avance_sert_puis_se_remplace() {
    let lanceur = lanceur();
    let compter = |nom: &str| {
        let demande = Demande::Compter { fichier: fichier(nom) };
        lanceur.executer(&demande, &Controle::default(), &|_, _| ()).map(|b| b.infos.pages)
    };
    for _ in 0..2 {
        lanceur.preparer();
        assert_eq!(compter("quatre-pages.pdf").unwrap(), 4);
    }
    // Sans moteur en réserve, il est lancé à la demande.
    assert_eq!(compter("quatre-pages.pdf").unwrap(), 4);
}
