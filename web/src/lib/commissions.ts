// Barème de commission d'apport, chargé depuis config/commissions.json (source unique).
// Client-safe (pas d'import server-only) : utilisable dans les pages serveur ET client.
//
// Modèle : la compagnie verse une commission "réelle" (taux_reel_par_produit, SANAD).
// L'apporteur touche une PART de cette commission (part_apporteur, 50 % par défaut).
// Le directeur peut fixer une part propre à chaque apporteur (User.partApporteur).
//   commission_apporteur = taux_reel(produit) × part_apporteur × prime nette

import config from '../../../config/commissions.json';

const TAUX_REEL: Record<string, number> = config.taux_reel_par_produit ?? {};
const DEFAUT_REEL: number = config.defaut_reel ?? 0;
export const PART_DEFAUT: number = config.part_apporteur_defaut ?? 0.5;

/** Taux de commission compagnie (réel) pour un code produit, en fraction. */
export function tauxReel(produitCode: string | null | undefined): number {
  if (!produitCode) return DEFAUT_REEL;
  return TAUX_REEL[produitCode] ?? DEFAUT_REEL;
}

/** Part effective de l'apporteur : son override s'il existe, sinon la valeur par défaut. */
export function partApporteur(override: number | null | undefined): number {
  return override != null && override >= 0 ? override : PART_DEFAUT;
}

/** Taux d'apport effectif (fraction) = taux réel du produit × part de l'apporteur. */
export function tauxApport(produitCode: string | null | undefined, partOverride?: number | null): number {
  return tauxReel(produitCode) * partApporteur(partOverride);
}

/** Commission d'apport en DH = taux réel × part × prime. 0 si pas de prime. */
export function calculerCommission(
  produitCode: string | null | undefined,
  prime: number | null | undefined,
  partOverride?: number | null,
): number {
  if (!prime || prime <= 0) return 0;
  return Math.round(tauxApport(produitCode, partOverride) * prime * 100) / 100;
}
