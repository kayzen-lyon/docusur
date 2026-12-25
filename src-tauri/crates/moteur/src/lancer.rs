//! Côté application : lance le moteur dans un ou plusieurs processus, relaie
//! l'avancement et sait tout arrêter.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;

use crate::erreur::{Code, Erreur, Resultat};
use crate::processus::{ecouter, ARGUMENT};
use crate::{Bilan, Demande, Suivi};

/// Permet d'arrêter un traitement en cours.
#[derive(Default)]
pub struct Controle {
    annule: AtomicBool,
    enfants: Mutex<Vec<Child>>,
}

impl Controle {
    pub fn annuler(&self) {
        self.annule.store(true, Ordering::SeqCst);
        if let Ok(mut enfants) = self.enfants.lock() {
            for enfant in enfants.iter_mut() {
                let _ = enfant.kill();
            }
        }
    }

    /// Comme [`Controle::annuler`], et attend que les processus aient rendu leurs fichiers.
    pub fn terminer(&self) {
        self.annuler();
        if let Ok(mut enfants) = self.enfants.lock() {
            for enfant in enfants.iter_mut() {
                let _ = enfant.wait();
            }
        }
    }

    pub fn est_annule(&self) -> bool {
        self.annule.load(Ordering::SeqCst)
    }
}

/// Programme à lancer : celui de l'application, avec [`ARGUMENT`].
pub struct Lanceur {
    programme: PathBuf,
    /// Moteur déjà lancé, en attente d'une demande : Windows met un quart de
    /// seconde à démarrer un programme, plus que bien des traitements.
    pret: Mutex<Option<Child>>,
}

impl Lanceur {
    pub fn new(programme: impl Into<PathBuf>) -> Self {
        Self { programme: programme.into(), pret: Mutex::default() }
    }

    /// Lance d'avance le moteur du prochain traitement, s'il n'y en a pas déjà un.
    /// Sans gravité en cas d'échec : il sera lancé à la demande.
    pub fn preparer(&self) {
        if let Ok(mut pret) = self.pret.lock() {
            if pret.is_none() {
                *pret = self.demarrer().ok();
            }
        }
    }

    fn prendre(&self) -> Resultat<Child> {
        if let Some(mut enfant) = self.pret.lock().ok().and_then(|mut pret| pret.take()) {
            // Encore en vie ?
            if matches!(enfant.try_wait(), Ok(None)) {
                return Ok(enfant);
            }
        }
        Ok(self.demarrer()?)
    }

    fn demarrer(&self) -> std::io::Result<Child> {
        let mut commande = Command::new(&self.programme);
        commande.arg(ARGUMENT).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        sans_console(&mut commande);
        let enfant = commande.spawn()?;
        lier(&enfant);
        Ok(enfant)
    }

    pub fn executer(&self, demande: &Demande, controle: &Controle, suivi: Suivi) -> Resultat<Bilan> {
        let texte = serde_json::to_vec(demande).map_err(|e| interne(e.to_string()))?;
        let mut enfant = self.prendre()?;
        let (entree, sortie) = (enfant.stdin.take(), enfant.stdout.take());
        let id = enfant.id();
        controle.enfants.lock().map_err(|_| interne("Moteur indisponible."))?.push(enfant);
        // Annulé pendant le lancement : le nouveau venu doit s'arrêter aussi.
        if controle.est_annule() {
            controle.annuler();
        }
        let (Some(mut entree), Some(sortie)) = (entree, sortie) else {
            return Err(interne("Moteur injoignable."));
        };
        // En cas d'échec ici, `ecouter` constate l'arrêt du processus.
        let _ = entree.write_all(&texte);
        drop(entree);
        let resultat = ecouter(std::io::BufReader::with_capacity(1 << 16, sortie), |a| suivi(a.fait, a.total));
        self.congedier(controle, id);
        resultat
    }

    /// Arrête le moteur lancé d'avance.
    pub fn renvoyer(&self) {
        if let Some(mut enfant) = self.pret.lock().ok().and_then(|mut pret| pret.take()) {
            let _ = enfant.kill();
            let _ = enfant.wait();
        }
    }

    fn congedier(&self, controle: &Controle, id: u32) {
        let enfant = controle.enfants.lock().ok().and_then(|mut enfants| {
            let rang = enfants.iter().position(|e| e.id() == id)?;
            Some(enfants.swap_remove(rang))
        });
        if let Some(mut enfant) = enfant {
            let _ = enfant.kill();
            let _ = enfant.wait();
        }
    }

    /// Reconnaissance de texte : les pages sont réparties entre plusieurs
    /// processus, puis assemblées. Rend le PDF ; les textes sont dans les infos.
    #[cfg(feature = "ocr")]
    pub fn ocr(
        &self,
        fichier: &Path,
        pages: &[usize],
        langues: &Path,
        travail: &Path,
        controle: &Controle,
        suivi: Suivi,
    ) -> Resultat<Bilan> {
        let compte = self.executer(&Demande::Compter { fichier: fichier.to_owned() }, controle, &|_, _| ())?;
        let pages = crate::ouvrir::choisir(pages, compte.infos.pages)?;
        let nombre = (crate::repartir::coeurs() / 2).clamp(1, 6).min(pages.len());
        // Lots contigus, de tailles égales à une page près.
        let lots: Vec<&[usize]> = (0..nombre)
            .map(|l| &pages[l * pages.len() / nombre..(l + 1) * pages.len() / nombre])
            .collect();
        let faites = AtomicUsize::new(0);
        let resultats: Vec<Resultat<(PathBuf, Vec<String>)>> = std::thread::scope(|portee| {
            let fils: Vec<_> = lots
                .iter()
                .enumerate()
                .map(|(rang, lot)| {
                    let (faites, total) = (&faites, pages.len());
                    portee.spawn(move || {
                        let demande = Demande::OcrLire {
                            fichier: fichier.to_owned(),
                            pages: lot.to_vec(),
                            langues: langues.to_owned(),
                            brouillon: travail.join(format!("brouillon-{rang}.pdf")),
                        };
                        let bilan = self
                            .executer(&demande, controle, &|_, _| suivi(faites.fetch_add(1, Ordering::Relaxed) + 1, total))
                            // Une page perdue rendrait le document incomplet : on arrête tout.
                            .inspect_err(|_| controle.annuler())?;
                        let chemin = travail.join(format!("calque-{rang}.pdf"));
                        let calque = bilan.sorties.into_iter().next().ok_or_else(|| interne("Calque absent."))?;
                        std::fs::write(&chemin, calque.octets)?;
                        Ok((chemin, bilan.infos.textes))
                    })
                })
                .collect();
            fils.into_iter().map(|f| f.join().unwrap_or_else(|_| Err(interne("Reconnaissance interrompue.")))).collect()
        });
        let (calques, textes): (Vec<_>, Vec<_>) = resultats.into_iter().collect::<Resultat<Vec<_>>>()?.into_iter().unzip();
        let demande = Demande::OcrAssembler { fichier: fichier.to_owned(), pages, calques };
        let mut bilan = self.executer(&demande, controle, &|_, _| ())?;
        bilan.infos.textes = textes.concat();
        Ok(bilan)
    }
}

impl Drop for Lanceur {
    fn drop(&mut self) {
        self.renvoyer();
    }
}

fn interne(message: impl Into<String>) -> Erreur {
    Erreur::new(Code::Interne, message)
}

#[cfg(windows)]
fn sans_console(commande: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    commande.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn sans_console(_: &mut Command) {}

/// Lie le moteur à l'application : si elle s'arrête, même brutalement, Windows
/// l'arrête aussi. Le groupe vit jusqu'à la fin du programme.
#[cfg(windows)]
fn lier(enfant: &Child) {
    use std::os::windows::io::AsRawHandle;
    use std::sync::OnceLock;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    static GROUPE: OnceLock<Option<usize>> = OnceLock::new();
    let groupe = GROUPE.get_or_init(|| unsafe {
        let groupe = CreateJobObjectW(None, None).ok()?;
        let mut limites = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limites.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(
            groupe,
            JobObjectExtendedLimitInformation,
            std::ptr::from_ref(&limites).cast(),
            size_of_val(&limites) as u32,
        )
        .ok()?;
        Some(groupe.0 as usize)
    });
    if let Some(groupe) = groupe {
        unsafe {
            let _ = AssignProcessToJobObject(HANDLE(*groupe as *mut _), HANDLE(enfant.as_raw_handle()));
        }
    }
}

#[cfg(not(windows))]
fn lier(_: &Child) {}
