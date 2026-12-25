//! Encodage des pages rendues (RVB, 8 bits) et assemblage en PDF d'images.

use std::io::Write;

use crate::erreur::{Code, Erreur, Resultat};

pub struct Image {
    pub largeur: u32,
    pub hauteur: u32,
    /// Trois octets par pixel, sans marge en fin de ligne.
    pub pixels: Vec<u8>,
}

impl Image {
    /// Réduit l'image pour qu'elle tienne dans un carré, par moyenne des pixels.
    pub fn vignette(&self, cote: u32) -> Image {
        let grand = self.largeur.max(self.hauteur).max(1);
        if grand <= cote {
            return Image { pixels: self.pixels.clone(), ..*self };
        }
        let reduire = |n: u32| (n * cote / grand).max(1);
        let (largeur, hauteur) = (reduire(self.largeur), reduire(self.hauteur));
        let borne = |i: u32, petit: u32, plein: u32| (u64::from(i) * u64::from(plein) / u64::from(petit)) as usize;
        let mut pixels = Vec::with_capacity((largeur * hauteur * 3) as usize);
        for y in 0..hauteur {
            let lignes = borne(y, hauteur, self.hauteur)..borne(y + 1, hauteur, self.hauteur);
            for x in 0..largeur {
                let colonnes = borne(x, largeur, self.largeur)..borne(x + 1, largeur, self.largeur);
                let nombre = (lignes.len() * colonnes.len()).max(1) as u32;
                let mut somme = [0u32; 3];
                for ligne in lignes.clone() {
                    let debut = (ligne * self.largeur as usize + colonnes.start) * 3;
                    for pixel in self.pixels[debut..debut + colonnes.len() * 3].chunks_exact(3) {
                        (0..3).for_each(|c| somme[c] += u32::from(pixel[c]));
                    }
                }
                pixels.extend(somme.map(|s| (s / nombre) as u8));
            }
        }
        Image { largeur, hauteur, pixels }
    }

    pub fn jpeg(&self, qualite: u8) -> Resultat<Vec<u8>> {
        let trop_grande = |_| Erreur::new(Code::Interne, "Image trop grande pour le format JPEG.");
        let (l, h) = (
            u16::try_from(self.largeur).map_err(trop_grande)?,
            u16::try_from(self.hauteur).map_err(trop_grande)?,
        );
        let mut octets = Vec::new();
        jpeg_encoder::Encoder::new(&mut octets, qualite.clamp(1, 100))
            .encode(&self.pixels, l, h, jpeg_encoder::ColorType::Rgb)
            .map_err(|e| Erreur::new(Code::Interne, format!("Image non enregistrée : {e}")))?;
        Ok(octets)
    }

    pub fn png(&self, ppp: f32) -> Resultat<Vec<u8>> {
        let echec = |e: png::EncodingError| Erreur::new(Code::Interne, format!("Image non enregistrée : {e}"));
        let mut octets = Vec::new();
        let mut encodeur = png::Encoder::new(&mut octets, self.largeur, self.hauteur);
        encodeur.set_color(png::ColorType::Rgb);
        encodeur.set_depth(png::BitDepth::Eight);
        encodeur.set_compression(png::Compression::Fast);
        let par_metre = (ppp / 0.0254).round() as u32;
        encodeur.set_pixel_dims(Some(png::PixelDimensions { xppu: par_metre, yppu: par_metre, unit: png::Unit::Meter }));
        let mut ecrivain = encodeur.write_header().map_err(echec)?;
        ecrivain.write_image_data(&self.pixels).map_err(echec)?;
        ecrivain.finish().map_err(echec)?;
        Ok(octets)
    }
}

/// Page faite d'une seule image JPEG, aux dimensions données en points.
pub struct PageImage {
    pub jpeg: Vec<u8>,
    pub pixels: (u32, u32),
    pub points: (f32, f32),
}

/// PDF dont chaque page est une image. Écrit directement : il ne contient que
/// quatre sortes d'objets.
pub fn pdf_d_images(pages: &[PageImage]) -> Resultat<Vec<u8>> {
    let mut pdf = b"%PDF-1.5\n%\xE2\xE3\xCF\xD3\n".to_vec();
    let mut positions = Vec::with_capacity(2 + pages.len() * 3);
    let mut objet = |pdf: &mut Vec<u8>, dictionnaire: String, flux: Option<&[u8]>| -> std::io::Result<()> {
        positions.push(pdf.len());
        write!(pdf, "{} 0 obj\n{dictionnaire}\n", positions.len())?;
        if let Some(flux) = flux {
            pdf.extend_from_slice(b"stream\n");
            pdf.extend_from_slice(flux);
            pdf.extend_from_slice(b"\nendstream\n");
        }
        pdf.extend_from_slice(b"endobj\n");
        Ok(())
    };
    let enfants: Vec<String> = (0..pages.len()).map(|i| format!("{} 0 R", 3 + i * 3)).collect();
    objet(&mut pdf, "<</Type/Catalog/Pages 2 0 R>>".into(), None)?;
    objet(&mut pdf, format!("<</Type/Pages/Count {}/Kids[{}]>>", pages.len(), enfants.join(" ")), None)?;
    for (i, page) in pages.iter().enumerate() {
        let (l, h) = page.points;
        let n = 3 + i * 3;
        let contenu = format!("q {l} 0 0 {h} 0 0 cm /I Do Q");
        objet(&mut pdf, format!(
            "<</Type/Page/Parent 2 0 R/MediaBox[0 0 {l} {h}]/Contents {} 0 R/Resources<</XObject<</I {} 0 R>>>>>>",
            n + 1, n + 2,
        ), None)?;
        objet(&mut pdf, format!("<</Length {}>>", contenu.len()), Some(contenu.as_bytes()))?;
        objet(&mut pdf, format!(
            "<</Type/XObject/Subtype/Image/Width {}/Height {}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length {}>>",
            page.pixels.0, page.pixels.1, page.jpeg.len(),
        ), Some(&page.jpeg))?;
    }
    let table = pdf.len();
    write!(pdf, "xref\n0 {}\n0000000000 65535 f \n", positions.len() + 1)?;
    for position in &positions {
        write!(pdf, "{position:010} 00000 n \n")?;
    }
    write!(pdf, "trailer\n<</Size {}/Root 1 0 R>>\nstartxref\n{table}\n%%EOF\n", positions.len() + 1)?;
    Ok(pdf)
}
