// courtage-pilot — routeur base sur la DB (table RoutingRule editable par tenant).
// Repond a l'exigence : mapping risque->departement editable sans redeploiement.
import { PrismaClient } from '@prisma/client';
import type { ClassificationResult, RoutingDecision } from '../domain/types.js';
import { resolveRoute, type NormalizedRule } from './match.js';

/** Regle telle que fournie par la source de donnees (nom de departement resolu). */
export interface RoutingRuleRow {
  type: string;
  sousType: string;
  departementNom: string;
  delaiCibleJours: number | null;
}

/** Fournit les regles de routage actives d'un tenant. */
export interface RoutingRuleRepository {
  listRules(tenantId: string): Promise<RoutingRuleRow[]>;
}

/** Routeur multi-tenant lisant les regles depuis un repository (DB en prod). */
export class DbRouter {
  constructor(private readonly repo: RoutingRuleRepository) {}

  async route(
    classification: ClassificationResult,
    tenantId: string,
  ): Promise<RoutingDecision | null> {
    const rows = await this.repo.listRules(tenantId);
    const rules: NormalizedRule[] = rows.map((r) => ({
      type: r.type,
      sousType: r.sousType,
      departement: r.departementNom,
      delaiCibleJours: r.delaiCibleJours,
    }));
    return resolveRoute(rules, classification);
  }
}

/** Impl in-memory (tests / dry-run). */
export class InMemoryRoutingRuleRepository implements RoutingRuleRepository {
  constructor(private readonly rowsByTenant: Record<string, RoutingRuleRow[]>) {}

  async listRules(tenantId: string): Promise<RoutingRuleRow[]> {
    return this.rowsByTenant[tenantId] ?? [];
  }
}

/** Impl Prisma (prod) : lit RoutingRule + Departement, regles actives uniquement. */
export class PrismaRoutingRuleRepository implements RoutingRuleRepository {
  constructor(private readonly prisma: PrismaClient = new PrismaClient()) {}

  async listRules(tenantId: string): Promise<RoutingRuleRow[]> {
    const rules = await this.prisma.routingRule.findMany({
      where: { tenantId, actif: true },
      include: { departement: true },
    });
    return rules.map((r) => ({
      type: r.type,
      sousType: r.sousType,
      departementNom: r.departement.nom,
      delaiCibleJours: r.delaiCibleJours,
    }));
  }
}
