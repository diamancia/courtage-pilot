// courtage-pilot — moteur de calcul des gestes commerciaux (plafonds config/caps.json).
// Determine le plafond autorise et si la demande est auto-validee ou escaladee.
import type { CapsConfig } from '../config/index.js';

export type ClassementK = 'K1' | 'K2' | 'K3';

export interface GesteInput {
  /** Classement client K1/K2/K3 (ignore si nouveau client full option auto). */
  classementK?: ClassementK;
  /** Branche : auto | mrp | rc_entreprise ... (cle de plafonds_par_branche). */
  branche: string;
  /** Prime nette du contrat (DH). */
  primeNette: number;
  /** Client ancien (>= 5 ans) — condition du bonus fidelite. */
  clientAncien?: boolean;
  /** Nombre de sinistres sur 3 ans — condition du bonus fidelite (<= 1). */
  sinistresSur3Ans?: number;
  /** Nouveau client (entree en relation). */
  nouveauClient?: boolean;
  /** Souscription full option a l'entree (declenche le forfait auto). */
  fullOptionEntree?: boolean;
  /** Montant du geste demande (DH). */
  montantDemande: number;
}

export interface GesteDecision {
  tauxBase: number | null;
  bonusFidelite: number;
  tauxClient: number | null;
  plafondBranche: number | null;
  montantMaxClient: number | null;
  /** Plafond final retenu (DH) = min(entitlement client, plafond branche), ou forfait. */
  plafondFinal: number;
  forfaitApplique: boolean;
  montantDemande: number;
  /** Depassement (DH) si la demande excede le plafond (0 sinon). */
  depassement: number;
  statut: 'auto_valide' | 'en_attente_validation';
  motif: string;
}

/** Le client est-il eligible au bonus fidelite ? (ancien ET faiblement sinistre) */
function eligibleBonus(input: GesteInput): boolean {
  return input.clientAncien === true && (input.sinistresSur3Ans ?? 0) <= 1;
}

/** Plafond de branche en DH, ou null si la branche n'est pas plafonnee en config. */
function plafondBranche(caps: CapsConfig, branche: string, primeNette: number): number | null {
  const b = caps.plafonds_par_branche[branche.toLowerCase()];
  if (!b) return null;
  const tauxMax = typeof b.taux_max_pct_prime_nette === 'number' ? b.taux_max_pct_prime_nette : null;
  const plafondValeur = typeof b.plafond_valeur_dh === 'number' ? b.plafond_valeur_dh : null;
  if (tauxMax === null) return plafondValeur;
  const parTaux = tauxMax * primeNette;
  // Regle auto : le plus petit des deux (% prime OU valeur plafond).
  return plafondValeur === null ? parTaux : Math.min(parTaux, plafondValeur);
}

/**
 * Calcule la decision de geste commercial :
 * - nouveau client + auto + full option -> forfait fixe (config nouveaux_clients) ;
 * - sinon bareme K1/K2/K3 (+ bonus fidelite), plafonne par la branche.
 * Depassement du plafond -> en_attente_validation (escalade hierarchique).
 */
export function computeGeste(input: GesteInput, caps: CapsConfig): GesteDecision {
  const round = (n: number) => Math.round(n * 100) / 100;

  // Cas special : forfait nouveau client full option en auto.
  const nc = caps.nouveaux_clients;
  if (
    input.nouveauClient === true &&
    input.fullOptionEntree === true &&
    input.branche.toLowerCase() === String(nc.branche ?? 'auto').toLowerCase() &&
    typeof nc.montant_dh === 'number'
  ) {
    const forfait = nc.montant_dh;
    const depassement = Math.max(0, input.montantDemande - forfait);
    return {
      tauxBase: null,
      bonusFidelite: 0,
      tauxClient: null,
      plafondBranche: null,
      montantMaxClient: null,
      plafondFinal: forfait,
      forfaitApplique: true,
      montantDemande: input.montantDemande,
      depassement: round(depassement),
      statut: depassement > 0 ? 'en_attente_validation' : 'auto_valide',
      motif:
        depassement > 0
          ? `demande ${input.montantDemande} DH > forfait nouveau client ${forfait} DH`
          : `forfait nouveau client full option (${forfait} DH)`,
    };
  }

  // Bareme K1/K2/K3.
  const kConf = input.classementK ? caps.classement_client[input.classementK] : undefined;
  if (!kConf) {
    return {
      tauxBase: null,
      bonusFidelite: 0,
      tauxClient: null,
      plafondBranche: null,
      montantMaxClient: null,
      plafondFinal: 0,
      forfaitApplique: false,
      montantDemande: input.montantDemande,
      depassement: input.montantDemande,
      statut: 'en_attente_validation',
      motif: 'classement client (K1/K2/K3) manquant ou inconnu',
    };
  }

  const tauxBase = kConf.taux_base;
  const bonus =
    eligibleBonus(input) && typeof caps.bonification_fidelite.points_supplementaires === 'number'
      ? caps.bonification_fidelite.points_supplementaires
      : 0;
  const tauxClient = tauxBase + bonus;
  const montantMaxClient = tauxClient * input.primeNette;

  const capBranche = plafondBranche(caps, input.branche, input.primeNette);
  const plafondFinal = capBranche === null ? montantMaxClient : Math.min(montantMaxClient, capBranche);

  const depassement = Math.max(0, input.montantDemande - plafondFinal);
  const brancheInconnue = capBranche === null;

  return {
    tauxBase,
    bonusFidelite: bonus,
    tauxClient: round(tauxClient),
    plafondBranche: capBranche === null ? null : round(capBranche),
    montantMaxClient: round(montantMaxClient),
    plafondFinal: round(plafondFinal),
    forfaitApplique: false,
    montantDemande: input.montantDemande,
    depassement: round(depassement),
    statut: depassement > 0 || brancheInconnue ? 'en_attente_validation' : 'auto_valide',
    motif: brancheInconnue
      ? `branche '${input.branche}' non plafonnee en config -> validation requise`
      : depassement > 0
        ? `depassement de ${round(depassement)} DH sur plafond ${round(plafondFinal)} DH`
        : `dans le plafond (${round(plafondFinal)} DH)`,
  };
}
