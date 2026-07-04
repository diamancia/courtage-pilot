// courtage-pilot — types metier partages
// Source de verite des 7 types de classification (+ non_identifie).

/** Les 7 types metier officiels de classification email. */
export const EMAIL_TYPES = [
  'reporting_branche',
  'synergie_leads',
  'reclamation',
  'sinistre',
  'souscription',
  'geste_commercial',
  'action_commerciale',
] as const;

export type EmailType = (typeof EMAIL_TYPES)[number];

/** Type retourne par la classification quand la confiance est insuffisante. */
export const NON_IDENTIFIE = 'non_identifie' as const;

export type ClassifiedType = EmailType | typeof NON_IDENTIFIE;

/** Statut de traitement d'un mail. */
export type EmailStatut = 'traite' | 'pending_review';

/** Entree brute d'un mail a traiter (subset Gmail). */
export interface RawEmail {
  gmailMessageId: string;
  from: string;
  subject: string;
  body: string;
  receivedAt?: string;
}

/** Sortie stricte attendue de la classification IA (JSON). */
export interface ClassificationResult {
  type: ClassifiedType;
  /** Sous-type libre (ex: "auto", "at", "incendie_rt") ou null. */
  sousType: string | null;
  /** Confiance 0-1. */
  confiance: number;
  /** Champs extraits, dependants du type (voir fixtures). */
  dataExtraite: Record<string, unknown>;
  /** Justification courte du modele (aide au debug / review). */
  justification?: string;
}

/** Decision de routage vers un departement. */
export interface RoutingDecision {
  type: ClassifiedType;
  sousType: string | null;
  departement: string;
  delaiCibleJours: number | null;
  /** true si on est tombe sur la regle "defaut" faute de sous-type precis. */
  fallbackDefaut: boolean;
}

/** Resultat complet du pipeline pour un mail. */
export interface ProcessedEmail {
  email: RawEmail;
  classification: ClassificationResult;
  statut: EmailStatut;
  routing: RoutingDecision | null;
  /** Raison du pending_review si applicable. */
  pendingReason?: string;
}
