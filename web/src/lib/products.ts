// Produits/branches lus depuis la source de vérité config/produits.json (racine).
// Importé au build (bundlé) — pas de lecture disque au runtime.
import produitsConfig from '../../../config/produits.json';

export type Produit = { code: string; label: string };
export type Branche = { key: string; label: string; produits: Produit[] };

const branchesRaw = (produitsConfig as { branches: Record<string, { label: string; produits: Produit[] }> })
  .branches;

export const BRANCHES: Branche[] = Object.entries(branchesRaw).map(([key, b]) => ({
  key,
  label: b.label,
  produits: b.produits,
}));

/** Tous les codes produit valides (pour valider un sous-type soumis). */
export const PRODUIT_CODES: Set<string> = new Set(
  BRANCHES.flatMap((b) => b.produits.map((p) => p.code)),
);

/** code produit -> libellé lisible (source unique — ne pas redéfinir ailleurs). */
export const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);

/** Libellé d'un code produit (— si absent/null). */
export function produitLabel(code: string | null | undefined): string {
  return code ? (PRODUIT_LABEL[code] ?? code) : '—';
}

/** code produit -> clé de branche (les règles de routage sont clés par branche). */
export const PRODUIT_TO_BRANCHE: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, b.key])),
);

// Types d'affaire qui peuvent être injectés (cf schema Affaire.type).
export const TYPES_AFFAIRE = [
  { code: 'souscription', label: 'Souscription' },
  { code: 'sinistre', label: 'Sinistre' },
  { code: 'reclamation', label: 'Réclamation' },
] as const;

export const TYPE_AFFAIRE_CODES: Set<string> = new Set(TYPES_AFFAIRE.map((t) => t.code));

// Origine (surtout pertinent pour une réclamation).
export const ORIGINES = [
  { code: 'client', label: 'Client' },
  { code: 'reseau', label: 'Réseau' },
] as const;

// Origine d'ENVOI du flux (qui a envoyé le mail) — clé du routage par expéditeur.
export const ORIGINE_FLUX_OPTIONS = [
  { code: 'client', label: 'Du client du cabinet' },
  { code: 'compagnie', label: 'De la compagnie d’assurance' },
  { code: 'interne', label: 'Interne (notre entreprise)' },
] as const;

// Statut de la DEMANDE (cycle de vie du dossier).
export const STATUT_DEMANDE_OPTIONS = [
  { code: 'nouveau', label: 'Nouveau' },
  { code: 'en_cours', label: 'En cours' },
  { code: 'pieces_a_ajouter', label: 'Pièces à ajouter' },
  { code: 'finalise', label: 'Finalisé' },
] as const;

export const ORIGINE_FLUX_CODES: Set<string> = new Set(ORIGINE_FLUX_OPTIONS.map((o) => o.code));
export const STATUT_DEMANDE_CODES: Set<string> = new Set(STATUT_DEMANDE_OPTIONS.map((o) => o.code));

// --- Mini-CRM : pipeline commercial (leads / prospects) ----------------------
export const LEAD_STATUT_OPTIONS = [
  { code: 'dans_le_pipe', label: 'Dans le pipe' },
  { code: 'en_negociation', label: 'En négociation' },
  { code: 'realise', label: 'Réalisé' },
  { code: 'perdu', label: 'Perdu' },
] as const;
export const LEAD_STATUT_CODES: Set<string> = new Set(LEAD_STATUT_OPTIONS.map((o) => o.code));

export const TYPE_CLIENT_OPTIONS = [
  { code: 'nouveau', label: 'Nouveau client (prospect)' },
  { code: 'existant', label: 'Client existant (cross-sell)' },
] as const;

export const RELANCE_CANAUX = [
  { code: 'appel', label: 'Appel' },
  { code: 'email', label: 'Email' },
  { code: 'visite', label: 'Visite' },
  { code: 'whatsapp', label: 'WhatsApp' },
] as const;

// Les 7 types de classification + non_identifie (pour le select éditable de qualification).
// Client-safe (pas d'import server-only) — la logique de qualif reste dans lib/qualify.ts.
export const CLASSIF_TYPE_OPTIONS = [
  { code: 'sinistre', label: 'Sinistre' },
  { code: 'souscription', label: 'Souscription' },
  { code: 'reclamation', label: 'Réclamation' },
  { code: 'geste_commercial', label: 'Geste commercial' },
  { code: 'synergie_leads', label: 'Synergie / lead' },
  { code: 'action_commerciale', label: 'Action commerciale' },
  { code: 'reporting_branche', label: 'Reporting branche' },
  // types critiques (flag rouge) :
  { code: 'recouvrement', label: '🔴 Recouvrement' },
  { code: 'reglement', label: '🔴 Règlement' },
  { code: 'vip', label: '🔴 VIP / prioritaire' },
  { code: 'non_identifie', label: 'Non identifié' },
] as const;
