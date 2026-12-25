//! Le moteur seul, pour les essais : l'application, elle, se relance elle-même.

fn main() {
    if std::env::var_os("MOTEUR_ESSAI_ECRITURE").is_some() {
        moteur::processus::restreindre();
        let chemin = std::env::temp_dir().join(format!("moteur-essai-{}", std::process::id()));
        let ecrit = std::fs::write(&chemin, b"x").is_ok();
        let _ = std::fs::remove_file(&chemin);
        std::process::exit(i32::from(ecrit));
    }
    std::process::exit(moteur::processus::servir());
}
