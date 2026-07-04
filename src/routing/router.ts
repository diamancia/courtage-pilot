// courtage-pilot — routeur base sur le fichier config (routing_matrix.json).
// Reste le defaut du pilote offline ; le DbRouter prend le relais quand la DB
// est branchee (regles editables sans redeploiement). Meme logique de match.
import type { RoutingMatrix } from '../config/index.js';
import type { ClassificationResult, RoutingDecision } from '../domain/types.js';
import { resolveRoute, type NormalizedRule } from './match.js';

export class Router {
  private readonly rules: NormalizedRule[];

  constructor(matrix: RoutingMatrix) {
    this.rules = matrix.routage.map((r) => ({
      type: r.type,
      sousType: r.sous_type,
      departement: r.departement,
      delaiCibleJours: r.delai_cible_jours,
    }));
  }

  route(classification: ClassificationResult): RoutingDecision | null {
    return resolveRoute(this.rules, classification);
  }
}
