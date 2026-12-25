//! Le moteur tourne dans un processus à part : l'application se relance
//! elle-même avec [`ARGUMENT`], lui donne une demande sur l'entrée standard et
//! lit les résultats sur la sortie standard. Un document qui ferait planter
//! MuPDF n'arrête que ce processus, et l'annulation est réelle : on le tue.
//!
//! La sortie est une suite de trames : un octet de type, la taille sur huit
//! octets (petit-boutiste), puis le contenu.

use std::io::{self, Read, Write};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::erreur::{Code, Erreur, Resultat};
use crate::{Bilan, Demande, Infos, Sortie, Travail};

pub const ARGUMENT: &str = "--moteur-pdf";

const AVANCEMENT: u8 = b'A';
const SORTIE: u8 = b'S';
const VIGNETTE: u8 = b'V';
const FIN: u8 = b'F';
const ECHEC: u8 = b'E';

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Avancement {
    pub fait: usize,
    pub total: usize,
}

fn ecrire_trame(sortie: &mut impl Write, genre: u8, contenu: &[u8]) -> io::Result<()> {
    sortie.write_all(&[genre])?;
    sortie.write_all(&(contenu.len() as u64).to_le_bytes())?;
    sortie.write_all(contenu)?;
    sortie.flush()
}

fn lire_trame(entree: &mut impl Read) -> io::Result<(u8, Vec<u8>)> {
    let mut entete = [0u8; 9];
    entree.read_exact(&mut entete)?;
    let mut taille = [0u8; 8];
    taille.copy_from_slice(&entete[1..]);
    let taille = u64::from_le_bytes(taille);
    let mut contenu = Vec::new();
    entree.take(taille).read_to_end(&mut contenu)?;
    if contenu.len() as u64 != taille {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    Ok((entete[0], contenu))
}

/// Côté moteur : traite une demande, puis s'arrête.
pub fn servir() -> i32 {
    let mut demande = String::new();
    if io::stdin().read_to_string(&mut demande).is_err() {
        return 2;
    }
    match repondre(&demande, io::stdout(), restreindre) {
        Ok(()) => 0,
        Err(_) => 1,
    }
}

/// `restreindre` est appelé une fois les fichiers de travail créés, et avant
/// l'ouverture du moindre document.
fn repondre(demande: &str, sortie: impl Write + Send, restreindre: fn()) -> io::Result<()> {
    let sortie = Mutex::new(sortie);
    let suivi = |fait, total| {
        let contenu = serde_json::to_vec(&Avancement { fait, total }).unwrap_or_default();
        if let Ok(mut sortie) = sortie.lock() {
            // L'application n'écoute plus : inutile de continuer.
            if ecrire_trame(&mut *sortie, AVANCEMENT, &contenu).is_err() {
                std::process::exit(3);
            }
        }
    };
    let resultat = serde_json::from_str::<Demande>(demande)
        .map_err(|e| Erreur::new(Code::Interne, format!("Demande incomprise : {e}")))
        .and_then(Travail::preparer)
        .and_then(|travail| {
            restreindre();
            travail.executer(&suivi)
        });
    let mut sortie = sortie.into_inner().map_err(|_| io::Error::other("sortie indisponible"))?;
    match resultat {
        Ok(bilan) => {
            for fichier in bilan.sorties {
                ecrire_trame(&mut sortie, SORTIE, &fichier.octets)?;
                if let Some(vignette) = fichier.vignette {
                    ecrire_trame(&mut sortie, VIGNETTE, &vignette)?;
                }
            }
            ecrire_trame(&mut sortie, FIN, &serde_json::to_vec(&bilan.infos)?)
        }
        Err(erreur) => ecrire_trame(&mut sortie, ECHEC, &serde_json::to_vec(&erreur)?),
    }
}

/// Côté application : lit les trames jusqu'au résultat ou à l'échec.
pub fn ecouter(mut entree: impl Read, mut avancer: impl FnMut(Avancement)) -> Resultat<Bilan> {
    let mut sorties: Vec<Sortie> = Vec::new();
    loop {
        // Fin prématurée : le processus s'est arrêté sans répondre.
        let (genre, contenu) = lire_trame(&mut entree)
            .map_err(|_| Erreur::new(Code::Interne, "Le moteur s'est arrêté de façon inattendue."))?;
        match genre {
            AVANCEMENT => avancer(decoder(&contenu)?),
            SORTIE => sorties.push(contenu.into()),
            VIGNETTE => {
                if let Some(derniere) = sorties.last_mut() {
                    derniere.vignette = Some(contenu);
                }
            }
            FIN => return Ok(Bilan { sorties, infos: decoder::<Infos>(&contenu)? }),
            ECHEC => return Err(decoder(&contenu)?),
            _ => return Err(Erreur::new(Code::Interne, "Réponse du moteur incomprise.")),
        }
    }
}

fn decoder<T: for<'a> Deserialize<'a>>(contenu: &[u8]) -> Resultat<T> {
    serde_json::from_slice(contenu)
        .map_err(|e| Erreur::new(Code::Interne, format!("Réponse du moteur incomprise : {e}")))
}

/// Retire au processus le droit d'écrire dans les fichiers de l'utilisateur
/// (niveau d'intégrité « faible » de Windows). Un document qui exploiterait
/// une faille de MuPDF ne pourrait rien modifier. Sans effet si Windows refuse.
#[cfg(windows)]
pub fn restreindre() {
    use windows::Win32::Foundation::{CloseHandle, HANDLE};
    use windows::Win32::Security::{
        CreateWellKnownSid, SetTokenInformation, TokenIntegrityLevel, WinLowLabelSid, PSID,
        SID_AND_ATTRIBUTES, TOKEN_ADJUST_DEFAULT, TOKEN_MANDATORY_LABEL, TOKEN_QUERY,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    /// SE_GROUP_INTEGRITY
    const INTEGRITE: u32 = 0x20;
    unsafe {
        let mut jeton = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_DEFAULT | TOKEN_QUERY, &mut jeton).is_err() {
            return;
        }
        let mut sid = [0u32; 17]; // SECURITY_MAX_SID_SIZE : 68 octets.
        let mut taille = size_of_val(&sid) as u32;
        let psid = PSID(sid.as_mut_ptr().cast());
        if CreateWellKnownSid(WinLowLabelSid, None, Some(psid), &mut taille).is_ok() {
            let niveau = TOKEN_MANDATORY_LABEL { Label: SID_AND_ATTRIBUTES { Sid: psid, Attributes: INTEGRITE } };
            let _ = SetTokenInformation(
                jeton,
                TokenIntegrityLevel,
                std::ptr::from_ref(&niveau).cast(),
                size_of_val(&niveau) as u32 + taille,
            );
        }
        let _ = CloseHandle(jeton);
    }
}

#[cfg(not(windows))]
pub fn restreindre() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn une_demande_incomprise_revient_en_erreur() {
        let mut tampon = Vec::new();
        repondre("{\"action\":\"effacer-le-disque\"}", &mut tampon, || ()).unwrap();
        let erreur = ecouter(tampon.as_slice(), |_| ()).unwrap_err();
        assert_eq!(erreur.code, Code::Interne);
    }

    #[test]
    fn un_arret_brutal_revient_en_erreur() {
        let mut tampon = Vec::new();
        ecrire_trame(&mut tampon, SORTIE, b"coupe en route").unwrap();
        tampon.truncate(12);
        assert_eq!(ecouter(tampon.as_slice(), |_| ()).unwrap_err().code, Code::Interne);
        assert_eq!(ecouter(io::empty(), |_| ()).unwrap_err().code, Code::Interne);
    }

    #[test]
    fn les_trames_gardent_sorties_et_vignettes() {
        let mut tampon = Vec::new();
        ecrire_trame(&mut tampon, AVANCEMENT, br#"{"fait":1,"total":2}"#).unwrap();
        ecrire_trame(&mut tampon, SORTIE, b"un").unwrap();
        ecrire_trame(&mut tampon, VIGNETTE, b"v").unwrap();
        ecrire_trame(&mut tampon, SORTIE, b"deux").unwrap();
        ecrire_trame(&mut tampon, FIN, br#"{"pages":2}"#).unwrap();
        let mut vus = Vec::new();
        let bilan = ecouter(tampon.as_slice(), |a| vus.push(a)).unwrap();
        assert_eq!(vus, [Avancement { fait: 1, total: 2 }]);
        assert_eq!(bilan.sorties[0].vignette.as_deref(), Some(&b"v"[..]));
        assert_eq!((bilan.sorties[1].octets.as_slice(), bilan.infos.pages), (&b"deux"[..], 2));
    }
}
