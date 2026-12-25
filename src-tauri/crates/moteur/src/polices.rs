//! Polices de remplacement, pour les PDF qui n'embarquent pas les leurs.
//! Celles de Windows, désignées directement : la recherche dans toutes les
//! polices installées prenait plusieurs secondes.

use std::path::PathBuf;
use std::sync::Once;

use mupdf::{set_font_loader, CjkFontOrdering, Font, FontHints, FontLoader};

/// Début du nom demandé (sans espace ni ponctuation), puis les fichiers :
/// normal, gras, italique, gras italique.
const FAMILLES: [(&str, [&str; 4]); 13] = [
    ("arialnarrow", ["ARIALN.TTF", "ARIALNB.TTF", "ARIALNI.TTF", "ARIALNBI.TTF"]),
    ("arial", ["arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf"]),
    ("timesnewroman", ["times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"]),
    ("couriernew", ["cour.ttf", "courbd.ttf", "couri.ttf", "courbi.ttf"]),
    ("calibri", ["calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf"]),
    ("cambria", ["cambria.ttc", "cambriab.ttf", "cambriai.ttf", "cambriaz.ttf"]),
    ("consolas", ["consola.ttf", "consolab.ttf", "consolai.ttf", "consolaz.ttf"]),
    ("georgia", ["georgia.ttf", "georgiab.ttf", "georgiai.ttf", "georgiaz.ttf"]),
    ("segoeui", ["segoeui.ttf", "segoeuib.ttf", "segoeuii.ttf", "segoeuiz.ttf"]),
    ("tahoma", ["tahoma.ttf", "tahomabd.ttf", "tahoma.ttf", "tahomabd.ttf"]),
    ("trebuchet", ["trebuc.ttf", "trebucbd.ttf", "trebucit.ttf", "trebucbi.ttf"]),
    ("verdana", ["verdana.ttf", "verdanab.ttf", "verdanai.ttf", "verdanaz.ttf"]),
    ("garamond", ["GARA.TTF", "GARABD.TTF", "GARAIT.TTF", "GARABD.TTF"]),
];

fn fichier_pour(nom: &str, gras: bool, italique: bool) -> Option<&'static str> {
    let simple: String = nom.chars().filter(char::is_ascii_alphanumeric).collect::<String>().to_ascii_lowercase();
    let gras = gras || simple.contains("bold");
    let italique = italique || simple.contains("italic") || simple.contains("oblique");
    let (_, fichiers) = FAMILLES.iter().find(|(debut, _)| simple.starts_with(debut))?;
    Some(fichiers[usize::from(gras) + 2 * usize::from(italique)])
}

struct PolicesWindows {
    dossier: PathBuf,
}

impl PolicesWindows {
    fn charger(&self, fichiers: &[&str]) -> Option<Font> {
        fichiers.iter().find_map(|f| Font::new(self.dossier.join(f).to_str()?).ok())
    }
}

impl FontLoader for PolicesWindows {
    fn load_font(&self, nom: &str, indices: FontHints) -> Option<Font> {
        self.charger(&[fichier_pour(nom, indices.bold, indices.italic)?])
    }

    fn load_cjk_font(&self, _: &str, ecriture: CjkFontOrdering, _: bool) -> Option<Font> {
        self.charger(match ecriture {
            CjkFontOrdering::AdobeCns => &["msjh.ttc", "mingliub.ttc"],
            CjkFontOrdering::AdobeGb => &["msyh.ttc", "simsun.ttc"],
            CjkFontOrdering::AdobeJapan => &["YuGothR.ttc", "msgothic.ttc"],
            CjkFontOrdering::AdobeKorea => &["malgun.ttf"],
        })
    }

    fn load_fallback_font(&self, ecriture: u32, _: u32, _: FontHints) -> Option<Font> {
        self.charger(match ecriture {
            mupdf_sys::UCDN_SCRIPT_HAN => &["msyh.ttc", "msgothic.ttc"],
            mupdf_sys::UCDN_SCRIPT_HIRAGANA | mupdf_sys::UCDN_SCRIPT_KATAKANA => &["YuGothR.ttc", "msgothic.ttc"],
            mupdf_sys::UCDN_SCRIPT_HANGUL => &["malgun.ttf"],
            mupdf_sys::UCDN_SCRIPT_THAI => &["LeelawUI.ttf", "tahoma.ttf"],
            mupdf_sys::UCDN_SCRIPT_DEVANAGARI => &["Nirmala.ttf", "Nirmala.ttc"],
            _ => &["segoeui.ttf"],
        })
    }
}

/// À appeler avant d'ouvrir un document.
pub fn installer() {
    static UNE_FOIS: Once = Once::new();
    UNE_FOIS.call_once(|| {
        if let Some(windows) = std::env::var_os("SystemRoot") {
            set_font_loader(PolicesWindows { dossier: PathBuf::from(windows).join("Fonts") });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::fichier_pour;

    #[test]
    fn reconnait_les_noms_usuels() {
        for (nom, attendu) in [
            ("ArialMT", Some("arial.ttf")),
            ("Arial,Bold", Some("arialbd.ttf")),
            ("ArialNarrow-Bold", Some("ARIALNB.TTF")),
            ("TimesNewRomanPS-BoldItalicMT", Some("timesbi.ttf")),
            ("Courier New", Some("cour.ttf")),
            // Fournies par MuPDF.
            ("Helvetica", None),
            ("Times-Roman", None),
        ] {
            assert_eq!(fichier_pour(nom, false, false), attendu, "{nom}");
        }
        assert_eq!(fichier_pour("Calibri", true, true), Some("calibriz.ttf"));
    }
}
