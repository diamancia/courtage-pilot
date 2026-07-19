// Moteur de qualification par mots-clés — PUR & client-safe (pas de server-only).
// Utilisé EN DIRECT côté cabinet (pendant la frappe) ET côté serveur (repli Claude).
// Longue liste FR extensible : le porteur ajoute des mots au fil de l'eau.

export type QualifKw = {
  type: string;
  sousType: string | null;
  confiance: number;
  critique: boolean;
  justification: string;
  motsTrouves: string[];
};

// Types "critiques" (flag rouge) — hors taxonomie des 7, ajoutés à la demande du porteur.
export const CRITIQUE_TYPES = new Set(['recouvrement', 'reglement', 'vip']);
export function estCritique(type: string): boolean {
  return CRITIQUE_TYPES.has(type);
}

type Regle = { type: string; critique?: boolean; confiance: number; mots: string[] };

// Ordre = priorité. Les types critiques d'abord (pour lever le flag rouge même
// s'ils cohabitent avec d'autres mots, ex: "règlement du sinistre" -> reglement).
const REGLES_TYPE: Regle[] = [
  { type: 'vip', critique: true, confiance: 0.9, mots: ['vip', 'prioritaire', 'urgent', 'urgence', 'grand compte', 'client strategique', 'client stratégique', 'sensible', 'escalade', 'pdg', 'directeur general', 'directeur général', 'tres important', 'très important'] },
  { type: 'recouvrement', critique: true, confiance: 0.9, mots: ['recouvrement', 'impaye', 'impayé', 'impayes', 'impayés', 'creance', 'créance', 'arriere', 'arriéré', 'arrieres', 'retard de paiement', 'non paiement', 'non-paiement', 'mise en demeure', 'contentieux', 'relance paiement', 'relance de paiement', 'solde debiteur', 'solde débiteur'] },
  { type: 'reglement', critique: true, confiance: 0.9, mots: ['reglement', 'règlement', 'remboursement', 'indemnisation', 'indemnite', 'indemnité', 'versement', 'decaissement', 'décaissement', 'quittance', 'cheque', 'chèque', 'virement sinistre', 'paiement sinistre', 'reglement sinistre', 'règlement sinistre'] },
  { type: 'reclamation', confiance: 0.86, mots: ['reclamation', 'réclamation', 'conteste', 'contestation', 'mecontent', 'mécontent', 'insatisfait', 'insatisfaction', 'litige', 'plainte', 'rejet', 'refus', 'desaccord', 'désaccord', 'accord exceptionnel', 'protestation'] },
  { type: 'geste_commercial', confiance: 0.86, mots: ['geste commercial', 'geste', 'ristourne', 'remise commerciale', 'remise', 'prolongation', 'vehicule de remplacement', 'véhicule de remplacement', 'vhr', 'faveur', 'effort commercial', 'commercial exceptionnel', 'reduction commerciale', 'réduction commerciale'] },
  { type: 'sinistre', confiance: 0.85, mots: ['sinistre', 'sinistres', 'accident', 'accidents', 'collision', 'choc', 'degat', 'dégât', 'degats', 'dégâts', 'bris', 'bris de glace', 'vol', 'declaration', 'déclaration', 'expertise', 'expert', 'constat', 'dommage', 'dommages', 'tamponnement', 'carambolage', 'catastrophe', 'degat des eaux', 'dégât des eaux', 'incendie declare', 'incendie déclaré'] },
  { type: 'souscription', confiance: 0.84, mots: ['souscription', 'devis', 'cotation', 'tarif', 'tarification', 'taux', 'prime', 'adhesion', 'adhésion', 'nouvelle affaire', 'affaire nouvelle', 'nouveau contrat', 'avenant', 'attestation', 'contrat', 'police', 'renouvellement', 'proposition dassurance', "proposition d'assurance"] },
  { type: 'synergie_leads', confiance: 0.83, mots: ['lead', 'leads', 'prospect', 'prospects', 'apporteur', 'bancassurance', 'crescendo', 'opportunite', 'opportunité', 'synergie', 'recommandation', 'piste commerciale'] },
  { type: 'action_commerciale', confiance: 0.82, mots: ['compte-rendu', 'compte rendu', 'visite', 'campagne', "plan d'action", 'challenge', 'animation', 'terrain', 'prospection', 'seminaire', 'séminaire', 'evenement', 'événement', 'flyer', 'flyers', 'co-visite', 'covisite'] },
  { type: 'reporting_branche', confiance: 0.8, mots: ['reporting', 'rapport', 'statistiques', 'stat', 'stats', 'tableau de bord', 'production mensuelle', 'bilan', "chiffre d'affaires", 'emissions', 'émissions', 'encaissement', 'kpi', 'indicateurs'] },
];

// Sous-type (branche/produit). "flotte" AVANT "auto" (flotte plus spécifique).
const REGLES_SOUSTYPE: { code: string; mots: string[] }[] = [
  { code: 'flotte_auto', mots: ['flotte', 'flottes', 'parc auto', 'parc automobile', "vehicules d'entreprise", "véhicules d'entreprise", 'parc de vehicules', 'parc de véhicules'] },
  { code: 'auto_mono', mots: ['auto', 'automobile', 'voiture', 'vehicule', 'véhicule', 'vhl', 'moto', 'deux-roues', 'deux roues', 'tourisme', 'monospace'] },
  { code: 'at', mots: ['accident du travail', 'at ', 'maladie professionnelle', 'revisable', 'accidents du travail'] },
  { code: 'maladie', mots: ['maladie', 'sante', 'santé', 'medical', 'médical', 'hospitalisation', 'soins', 'mutuelle', 'frais medicaux', 'frais médicaux', 'complementaire sante', 'complémentaire santé'] },
  { code: 'mrp', mots: ['mrp', 'multirisque professionnelle', 'multirisque pro', 'local commercial', 'commerce', 'fonds de commerce'] },
  { code: 'mrh', mots: ['mrh', 'multirisque habitation', 'habitation', 'logement', 'appartement', 'maison', 'residence', 'résidence'] },
  { code: 'incendie', mots: ['incendie', 'feu', 'explosion'] },
  { code: 'rt', mots: ['risques techniques', 'bris de machine', 'tous risques chantier', 'montage essai', 'montage-essai'] },
  { code: 'rc_entreprise', mots: ['responsabilite civile', 'responsabilité civile', 'rc entreprise', 'rc pro', 'rc professionnelle'] },
  { code: 'transport_maritime', mots: ['maritime', 'transport maritime', 'marchandises transportees', 'marchandises transportées', 'corps de navire', 'facultes maritimes', 'facultés maritimes'] },
];

function contient(hay: string, mot: string): boolean {
  // Recherche simple insensible casse/accents déjà normalisés en amont.
  return hay.includes(mot.toLowerCase());
}

/** Normalise (minuscule + accents conservés car les mots-clés couvrent les 2 formes). */
function norm(s: string): string {
  return ` ${s.toLowerCase()} `;
}

export function qualifierParMotsCles(objet: string, corps: string): QualifKw {
  const texte = norm(`${objet} ${corps}`);

  let sousType: string | null = null;
  for (const r of REGLES_SOUSTYPE) {
    if (r.mots.some((m) => contient(texte, m))) {
      sousType = r.code;
      break;
    }
  }

  for (const r of REGLES_TYPE) {
    const trouves = r.mots.filter((m) => contient(texte, m));
    if (trouves.length > 0) {
      return {
        type: r.type,
        // Les types critiques et non-affaire ne portent pas de branche produit.
        sousType: r.type === 'reclamation' ? null : sousType,
        confiance: r.confiance,
        critique: Boolean(r.critique),
        justification: `Mot-clé « ${trouves[0]} » → ${r.type}`,
        motsTrouves: trouves,
      };
    }
  }

  return {
    type: 'non_identifie',
    sousType,
    confiance: 0.3,
    critique: false,
    justification: 'Aucun mot-clé reconnu — à qualifier manuellement.',
    motsTrouves: [],
  };
}
