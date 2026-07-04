import { describe, it, expect } from 'vitest';
import { Router } from '../src/routing/router.js';
import { loadRoutingMatrix } from '../src/config/index.js';
import type { ClassificationResult } from '../src/domain/types.js';

const router = new Router(loadRoutingMatrix());

function classif(partial: Partial<ClassificationResult>): ClassificationResult {
  return {
    type: 'sinistre',
    sousType: null,
    confiance: 0.95,
    dataExtraite: {},
    ...partial,
  };
}

describe('Router', () => {
  it('route un sinistre auto vers SINISTRES AUTO avec delai 3j', () => {
    const d = router.route(classif({ type: 'sinistre', sousType: 'auto' }));
    expect(d).not.toBeNull();
    expect(d!.departement).toBe('SINISTRES AUTO');
    expect(d!.delaiCibleJours).toBe(3);
    expect(d!.fallbackDefaut).toBe(false);
  });

  it('normalise la casse du sous-type', () => {
    const d = router.route(classif({ type: 'sinistre', sousType: 'AUTO' }));
    expect(d!.departement).toBe('SINISTRES AUTO');
  });

  it('tombe sur la regle defaut quand le sous-type est inconnu', () => {
    const d = router.route(classif({ type: 'sinistre', sousType: 'inconnu' }));
    expect(d).not.toBeNull();
    expect(d!.fallbackDefaut).toBe(true);
    expect(d!.departement).toBe('GESTION PRODUCTION'); // sinistre/defaut
  });

  it('route une reclamation vers la direction generale', () => {
    const d = router.route(classif({ type: 'reclamation', sousType: null }));
    expect(d!.departement).toBe('DIRECTION GENERALE');
    expect(d!.delaiCibleJours).toBe(2);
  });

  it('retourne null pour non_identifie', () => {
    const d = router.route(classif({ type: 'non_identifie', confiance: 0.2 }));
    expect(d).toBeNull();
  });

  it('route reporting_branche avec delai null (pas de SLA)', () => {
    const d = router.route(classif({ type: 'reporting_branche', sousType: null }));
    expect(d!.departement).toBe('GESTION PRODUCTION');
    expect(d!.delaiCibleJours).toBeNull();
  });
});
