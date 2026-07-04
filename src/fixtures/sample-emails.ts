// courtage-pilot — echantillon de mails derive de fixtures/exemples_mails_classification.md
// Utilise par le dry-run et les tests. `expectedType` = type attendu (verite terrain).
import type { EmailType, RawEmail } from '../domain/types.js';

export interface SampleEmail extends RawEmail {
  expectedType: EmailType;
}

export const SAMPLE_EMAILS: SampleEmail[] = [
  {
    gmailMessageId: 'fixture-1',
    from: 'cabinet@example.ma',
    subject: 'Demande de Rabais — cotation AT revisable — AMED DENTAL',
    body: "Bonjour, je vous prie d'intervenir pour avoir une offre favorable pour le contrat revisable remplacant le 1er contrat forfaitaire. Un taux similaire (1.50%) sera valide par le client. Le client a paye en 2020 un total de prime de 200 000 DHS.",
    expectedType: 'souscription',
  },
  {
    gmailMessageId: 'fixture-2',
    from: 'cabinet@example.ma',
    subject: 'Demande de devis — RC Professionnelle medicale',
    body: 'Bonjour, suite a notre entretien telephonique, je vous communique les renseignements pour la caravane medicale NKOB 2019. Nombre de praticiens : 8 medecins et chirurgiens-dentistes. Merci de me communiquer votre offre.',
    expectedType: 'souscription',
  },
  {
    gmailMessageId: 'fixture-3',
    from: 'cabinet@example.ma',
    subject: 'Panne du 01/09/2020 — Assure STE CDVI — VHL Volvo S90 — Police RMA 5740',
    body: "Bonjour, notre assure a besoin d'une prolongation du vehicule de remplacement de 3 jours supplementaires. RMA Assistance attend votre accord pour ce geste commercial. Merci de marquer votre accord.",
    expectedType: 'geste_commercial',
  },
  {
    gmailMessageId: 'fixture-4',
    from: 'cabinet@example.ma',
    subject: 'STAT MULT ET AT : GESTE CO — 3 jours — prolongation vehicule Ste NORD USINAGE',
    body: "Bonjour, je te prie d'accorder cette sollicitation de geste commercial. Client gerant de Ste NORD USINAGE, plusieurs risques en portefeuille (Auto, AT, MRP, MRH).",
    expectedType: 'geste_commercial',
  },
  {
    gmailMessageId: 'fixture-5',
    from: 'cabinet@example.ma',
    subject: 'Ste GEMAP INTERNATIONAL — Police 6566.793.18.000004 — Sinistre du 06/03/2019',
    body: "Declaration et suivi d'un dossier sinistre entreprise, echanges avec le service investigation sur les pieces manquantes et l'avancement du dossier.",
    expectedType: 'sinistre',
  },
  {
    gmailMessageId: 'fixture-6',
    from: 'cabinet@example.ma',
    subject: 'Ste Transport Ennasr — Camions Mle 33492-A-14 / Mle 65193-A-07',
    body: "Le cabinet conteste le rejet de deux dossiers sinistres motive par declaration tardive, en l'absence de PV de gendarmerie. Le client represente 514 KDH de prime annuelle. Demande d'un accord exceptionnel pour l'ouverture des deux dossiers.",
    expectedType: 'reclamation',
  },
  {
    gmailMessageId: 'fixture-7',
    from: 'cabinet@example.ma',
    subject: 'Sim Crescendo — Rivaltech',
    body: "Transmission d'un lead : societe Rivaltech, contact Bahar Oussama, interessee par un placement de 2 000 000 DH sur le produit d'epargne CRESCENDO. Affaire apportee par une chargee de clientele bancaire (synergie bancassurance). Relance en cours.",
    expectedType: 'synergie_leads',
  },
  {
    gmailMessageId: 'fixture-8',
    from: 'cabinet@example.ma',
    subject: 'Compte-rendu visite prospect — Thyssenkrupp Maroc',
    body: "Le cabinet transmet le compte-rendu d'une reunion tenue avec un prospect industriel (Thyssenkrupp Maroc), en cours d'installation sur un parc industriel. Demande une visite de risque suivie d'une reunion de travail, propose une date la semaine suivante.",
    expectedType: 'action_commerciale',
  },
];
