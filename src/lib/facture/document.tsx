import type { CSSProperties, ReactNode } from 'react';
import { PageNumber, TotalPages } from 'takumi-pdf/primitives';
import { calculerTotaux, dateLisible, euros, prixLisible, tauxLisible, totalLigne } from './calculs';
import { MARGES } from './marges';
import { identite, mentions, nomEmetteur } from './mentions';
import type { Saisie } from './types';

// Modèle du PDF, mis en page par Takumi (CSS, tableaux coupés entre deux pages
// avec répétition de l'en-tête). Inspiré du modèle « invoice-classic » de pdfcn.

const MARINE = '#1f3b61';
const GRIS = '#55606e';
const FILET = '#d5dae1';

const ligneFlex: CSSProperties = { display: 'flex', justifyContent: 'space-between' };
/** Garde les retours à la ligne saisis (adresses, notes) et coupe un mot trop long. */
const texteLibre: CSSProperties = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

function Bloc({ titre, children, style }: { titre: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, ...style }}>
      <h2 style={{ margin: 0, fontSize: 11, color: GRIS, fontWeight: 700 }}>{titre}</h2>
      {children}
    </div>
  );
}

const Texte = ({ children, fort }: { children: ReactNode; fort?: boolean }) => (
  <p style={{ margin: 0, fontWeight: fort ? 700 : 400, ...texteLibre }}>{children}</p>
);

function Lignes({ saisie }: { saisie: Saisie }) {
  const avecTva = saisie.regime === 'tva';
  const cellule = (droite = true): CSSProperties => ({
    padding: '7px 8px', verticalAlign: 'top', textAlign: droite ? 'right' : 'left', borderBottom: `1px solid ${FILET}`,
  });
  const entete = (largeur: string, droite = true): CSSProperties => ({
    ...cellule(droite), width: largeur, color: '#ffffff', backgroundColor: MARINE, fontWeight: 700, borderBottom: 'none',
  });
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
      <thead>
        <tr>
          <th scope="col" style={entete(avecTva ? '43%' : '53%', false)}>Désignation</th>
          <th scope="col" style={entete('15%')}>Quantité</th>
          <th scope="col" style={entete('16%')}>Prix unitaire HT</th>
          {avecTva && <th scope="col" style={entete('10%')}>TVA</th>}
          <th scope="col" style={entete('16%')}>Total HT</th>
        </tr>
      </thead>
      <tbody>
        {saisie.lignes.map((ligne, index) => (
          <tr key={index}>
            <td style={{ ...cellule(false), ...texteLibre }}>{ligne.designation.trim()}</td>
            <td style={{ ...cellule(), overflowWrap: 'anywhere' }}>{`${ligne.quantite.trim().replace('.', ',')} ${ligne.unite.trim()}`.trim()}</td>
            <td style={cellule()}>{prixLisible(ligne.prix)}</td>
            {avecTva && <td style={cellule()}>{tauxLisible(ligne.taux)}</td>}
            <td style={cellule()}>{euros(totalLigne(ligne) ?? 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Totaux({ saisie }: { saisie: Saisie }) {
  const { ht, tva, ttc } = calculerTotaux(saisie.lignes, saisie.regime);
  const rang: CSSProperties = { ...ligneFlex, padding: '5px 8px', borderBottom: `1px solid ${FILET}` };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 'auto', width: 300, breakInside: 'avoid' }}>
      <div style={rang}><span>Total HT</span><span>{euros(ht)}</span></div>
      {tva.map(({ taux, base, montant }) => (
        <div key={taux} style={rang}><span>{`TVA ${tauxLisible(taux)} sur ${euros(base)}`}</span><span>{euros(montant)}</span></div>
      ))}
      <div style={{ ...ligneFlex, padding: '8px', marginTop: 4, fontSize: 16, fontWeight: 700, color: MARINE }}>
        <span>{saisie.regime === 'tva' ? 'Total TTC' : 'Total à payer'}</span><span>{euros(ttc)}</span>
      </div>
    </div>
  );
}

function BonPourAccord() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginLeft: 'auto', width: 300, height: 120, padding: 12, border: `1px solid ${FILET}`, borderRadius: 6, breakInside: 'avoid' }}>
      <Texte fort>Bon pour accord</Texte>
      <p style={{ margin: 0, color: GRIS, fontSize: 11 }}>Date, mention manuscrite « Bon pour accord » et signature du client</p>
    </div>
  );
}

export function DocumentFacture({ saisie }: { saisie: Saisie }) {
  const { emetteur, client } = saisie;
  const facture = saisie.nature === 'facture';
  const reperes = [
    ['Date', dateLisible(saisie.date)],
    [facture ? 'Vente ou prestation' : '', dateLisible(saisie.dateOperation)],
    [facture ? 'Échéance' : 'Valable jusqu’au', dateLisible(saisie.echeance)],
    [saisie.bonCommande.trim() ? 'Bon de commande' : '', saisie.bonCommande.trim()],
  ].filter(([libelle]) => libelle);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 12, lineHeight: 1.45, color: '#1b2430' }}>
      <div style={{ ...ligneFlex, gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 310 }}>
          {saisie.logo && <img src={saisie.logo} alt="Logo" style={{ maxWidth: 170, maxHeight: 70, objectFit: 'contain', alignSelf: 'flex-start' }} />}
          <Bloc titre={facture ? 'Vendeur' : 'Prestataire'}>
            <Texte fort>{nomEmetteur(saisie)}</Texte>
            <Texte>{[emetteur.adresse, emetteur.telephone, emetteur.email].map((texte) => texte.trim()).filter(Boolean).join('\n')}</Texte>
          </Bloc>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 300 }}>
          <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.2, color: MARINE, ...texteLibre }}>{`${facture ? 'Facture' : 'Devis'} ${saisie.numero.trim()}`}</h1>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {reperes.map(([libelle, valeur]) => (
              <div key={libelle} style={{ ...ligneFlex, gap: 12 }}><span style={{ color: GRIS, flexShrink: 0 }}>{libelle}</span><span style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{valeur}</span></div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ ...ligneFlex, gap: 24 }}>
        <Bloc titre="Client" style={{ width: 310 }}>
          <Texte fort>{client.nom.trim()}</Texte>
          {client.adresse.trim() && <Texte>{client.adresse.trim()}</Texte>}
          {client.type === 'pro' && client.siren.trim() && <Texte>{`SIREN ${client.siren.replace(/\s/g, '').slice(0, 9)}`}</Texte>}
          {client.type === 'pro' && client.tva.trim() && <Texte>{`TVA ${client.tva.replace(/\s/g, '').toUpperCase()}`}</Texte>}
        </Bloc>
        {facture && client.livraison.trim() && (
          <Bloc titre="Adresse de livraison" style={{ width: 300 }}><Texte>{client.livraison.trim()}</Texte></Bloc>
        )}
        {!facture && saisie.lieu.trim() && (
          <Bloc titre="Lieu d'exécution" style={{ width: 300 }}><Texte>{saisie.lieu.trim()}</Texte></Bloc>
        )}
      </div>

      <Lignes saisie={saisie} />
      <Totaux saisie={saisie} />
      {!facture && <BonPourAccord />}

      {(saisie.paiement.trim() || emetteur.iban.trim()) && (
        <Bloc titre="Règlement" style={{ breakInside: 'avoid' }}>
          {saisie.paiement.trim() && <Texte>{saisie.paiement.trim()}</Texte>}
          {emetteur.iban.trim() && <Texte>{`IBAN : ${(emetteur.iban.replace(/\s/g, '').toUpperCase().match(/.{1,4}/g) ?? []).join(' ')}`}</Texte>}
        </Bloc>
      )}
      {saisie.notes.trim() && <Bloc titre="Notes"><Texte>{saisie.notes.trim()}</Texte></Bloc>}
      <Bloc titre="Mentions" style={{ fontSize: 11, breakInside: 'avoid' }}>
        {mentions(saisie).map((mention) => <Texte key={mention}>{mention}</Texte>)}
      </Bloc>
    </div>
  );
}

export function PiedDePage({ saisie }: { saisie: Saisie }) {
  return (
    <div style={{ ...ligneFlex, width: '100%', gap: 24, padding: `0 ${MARGES.right}px 28px ${MARGES.left}px`, fontSize: 10, color: GRIS }}>
      <span style={{ flex: 1, ...texteLibre }}>{identite(saisie)}</span>
      <span>Page <PageNumber /> / <TotalPages /></span>
    </div>
  );
}
