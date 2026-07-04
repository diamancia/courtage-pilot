// courtage-pilot — logique de matching de routage, partagee entre le routeur
// fichier (config JSON) et le routeur DB (RoutingRule). Pure et testable.
import { NON_IDENTIFIE, type ClassificationResult, type RoutingDecision } from '../domain/types.js';

const DEFAUT = 'defaut';

/** Regle normalisee independante de la source (fichier ou DB). */
export interface NormalizedRule {
  type: string;
  sousType: string; // "defaut" pour la regle de repli
  departement: string;
  delaiCibleJours: number | null;
}

/**
 * Match exact (type, sousType) sinon fallback (type, "defaut").
 * non_identifie n'est jamais route (pending_review).
 */
export function resolveRoute(
  rules: NormalizedRule[],
  classification: ClassificationResult,
): RoutingDecision | null {
  const { type, sousType } = classification;
  if (type === NON_IDENTIFIE) return null;

  const normalizedSousType = (sousType ?? '').trim().toLowerCase() || null;

  if (normalizedSousType) {
    const exact = rules.find((r) => r.type === type && r.sousType === normalizedSousType);
    if (exact) return toDecision(exact, normalizedSousType, false);
  }

  const fallback = rules.find((r) => r.type === type && r.sousType === DEFAUT);
  if (fallback) return toDecision(fallback, normalizedSousType, true);

  return null;
}

function toDecision(
  rule: NormalizedRule,
  sousType: string | null,
  fallbackDefaut: boolean,
): RoutingDecision {
  return {
    type: rule.type as RoutingDecision['type'],
    sousType,
    departement: rule.departement,
    delaiCibleJours: rule.delaiCibleJours,
    fallbackDefaut,
  };
}
