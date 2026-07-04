import { describe, it, expect } from 'vitest';
import { applyConfidenceThreshold } from '../src/classification/classifier.js';
import { parseClassification } from '../src/classification/claude-classifier.js';
import type { ClassificationResult } from '../src/domain/types.js';

function base(partial: Partial<ClassificationResult>): ClassificationResult {
  return { type: 'sinistre', sousType: 'auto', confiance: 0.9, dataExtraite: {}, ...partial };
}

describe('applyConfidenceThreshold', () => {
  it('laisse passer une classification au-dessus du seuil', () => {
    const r = applyConfidenceThreshold(base({ confiance: 0.9 }), 0.8);
    expect(r.type).toBe('sinistre');
  });

  it('rabat vers non_identifie sous le seuil', () => {
    const r = applyConfidenceThreshold(base({ confiance: 0.5 }), 0.8);
    expect(r.type).toBe('non_identifie');
  });

  it('ne modifie pas un non_identifie deja bas', () => {
    const r = applyConfidenceThreshold(base({ type: 'non_identifie', confiance: 0.1 }), 0.8);
    expect(r.type).toBe('non_identifie');
  });

  it('ne mute pas l objet source', () => {
    const src = base({ confiance: 0.4 });
    applyConfidenceThreshold(src, 0.8);
    expect(src.type).toBe('sinistre');
  });
});

describe('parseClassification', () => {
  it('parse une sortie JSON valide', () => {
    const raw = JSON.stringify({
      type: 'souscription',
      sousType: 'at',
      confiance: 0.92,
      dataExtraite: { client: 'AMED DENTAL' },
      justification: 'demande de cotation',
    });
    const r = parseClassification(raw);
    expect(r.type).toBe('souscription');
    expect(r.sousType).toBe('at');
    expect(r.dataExtraite.client).toBe('AMED DENTAL');
  });

  it('clamp la confiance dans [0,1]', () => {
    const r = parseClassification(
      JSON.stringify({ type: 'sinistre', sousType: null, confiance: 5, dataExtraite: {} }),
    );
    expect(r.confiance).toBe(1);
  });

  it('leve une erreur sur JSON invalide', () => {
    expect(() => parseClassification('pas du json')).toThrow(/JSON invalide/);
  });
});
