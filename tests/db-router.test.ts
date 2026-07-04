import { describe, it, expect } from 'vitest';
import {
  DbRouter,
  InMemoryRoutingRuleRepository,
  type RoutingRuleRow,
} from '../src/routing/db-router.js';
import type { ClassificationResult } from '../src/domain/types.js';

const TENANT = 'tenant-pilote';

const rows: RoutingRuleRow[] = [
  { type: 'sinistre', sousType: 'auto', departementNom: 'SINISTRES AUTO', delaiCibleJours: 3 },
  { type: 'sinistre', sousType: 'defaut', departementNom: 'GESTION PRODUCTION', delaiCibleJours: 5 },
  { type: 'reclamation', sousType: 'defaut', departementNom: 'DIRECTION GENERALE', delaiCibleJours: 2 },
];

const router = new DbRouter(new InMemoryRoutingRuleRepository({ [TENANT]: rows }));

function classif(p: Partial<ClassificationResult>): ClassificationResult {
  return { type: 'sinistre', sousType: null, confiance: 0.95, dataExtraite: {}, ...p };
}

describe('DbRouter', () => {
  it('route un sinistre auto (match exact) depuis la DB', async () => {
    const d = await router.route(classif({ type: 'sinistre', sousType: 'auto' }), TENANT);
    expect(d?.departement).toBe('SINISTRES AUTO');
    expect(d?.delaiCibleJours).toBe(3);
    expect(d?.fallbackDefaut).toBe(false);
  });

  it('applique la regle defaut si le sous-type est inconnu', async () => {
    const d = await router.route(classif({ type: 'sinistre', sousType: 'xyz' }), TENANT);
    expect(d?.departement).toBe('GESTION PRODUCTION');
    expect(d?.fallbackDefaut).toBe(true);
  });

  it('retourne null pour non_identifie', async () => {
    const d = await router.route(classif({ type: 'non_identifie', confiance: 0.2 }), TENANT);
    expect(d).toBeNull();
  });

  it('retourne null pour un tenant sans regles', async () => {
    const d = await router.route(classif({ type: 'sinistre', sousType: 'auto' }), 'tenant-inconnu');
    expect(d).toBeNull();
  });
});
