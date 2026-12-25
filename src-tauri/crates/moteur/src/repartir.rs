use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use crate::erreur::{Code, Erreur, Resultat};
use crate::Suivi;

/// Pile des fils : MuPDF descend profondément dans certains documents.
const PILE: usize = 8 * 1024 * 1024;

pub fn coeurs() -> usize {
    std::thread::available_parallelism().map_or(2, |n| n.get())
}

/// Fait `total` tâches sur plusieurs fils et rend les résultats dans l'ordre.
/// `preparer` ouvre le document une fois par fil : un document MuPDF ne se
/// partage pas. La première erreur arrête les autres fils.
pub fn repartir<E, T: Send>(
    total: usize,
    fils: usize,
    suivi: Suivi,
    preparer: impl Fn() -> Resultat<E> + Sync,
    faire: impl Fn(&mut E, usize) -> Resultat<T> + Sync,
) -> Resultat<Vec<T>> {
    let prochaine = AtomicUsize::new(0);
    let faites = AtomicUsize::new(0);
    let resultats: Mutex<Vec<Option<T>>> = Mutex::new((0..total).map(|_| None).collect());

    let travailler = || -> Resultat<()> {
        let mut etat = preparer()?;
        loop {
            let i = prochaine.fetch_add(1, Ordering::Relaxed);
            if i >= total {
                return Ok(());
            }
            let resultat = faire(&mut etat, i).inspect_err(|_| prochaine.store(total, Ordering::Relaxed))?;
            resultats.lock().map_err(|_| arrete())?[i] = Some(resultat);
            suivi(faites.fetch_add(1, Ordering::Relaxed) + 1, total);
        }
    };

    std::thread::scope(|portee| -> Resultat<()> {
        let mut lances = Vec::new();
        for _ in 0..fils.clamp(1, total.max(1)) {
            lances.push(std::thread::Builder::new().stack_size(PILE).spawn_scoped(portee, travailler)?);
        }
        lances.into_iter().try_for_each(|fil| fil.join().map_err(|_| arrete())?)
    })?;

    let resultats = resultats.into_inner().map_err(|_| arrete())?;
    resultats.into_iter().map(|r| r.ok_or_else(arrete)).collect()
}

fn arrete() -> Erreur {
    Erreur::new(Code::Interne, "Le traitement s'est arrêté avant la fin.")
}
