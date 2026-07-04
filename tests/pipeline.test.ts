import { describe, it, expect } from 'vitest';
import { Router } from '../src/routing/router.js';
import { loadRoutingMatrix } from '../src/config/index.js';
import { processEmail, type Pipeline } from '../src/pipeline/process-email.js';
import { StubClassifier } from '../src/classification/stub-classifier.js';
import type { Classifier } from '../src/classification/classifier.js';
import type { ClassificationResult, RawEmail } from '../src/domain/types.js';
import { SAMPLE_EMAILS } from '../src/fixtures/sample-emails.js';

const router = new Router(loadRoutingMatrix());

/** Classifieur qui renvoie toujours le meme resultat (pour isoler la logique pipeline). */
function fixedClassifier(result: ClassificationResult): Classifier {
  return { classify: async () => result };
}

const email: RawEmail = { gmailMessageId: 'm', from: 'a@b.ma', subject: 's', body: 'b' };

describe('processEmail', () => {
  it('marque pending_review quand la confiance est sous le seuil', async () => {
    const pipeline: Pipeline = {
      classifier: fixedClassifier({
        type: 'sinistre',
        sousType: 'auto',
        confiance: 0.5,
        dataExtraite: {},
      }),
      router,
      confidenceThreshold: 0.8,
    };
    const r = await processEmail(email, pipeline);
    expect(r.statut).toBe('pending_review');
    expect(r.classification.type).toBe('non_identifie');
    expect(r.routing).toBeNull();
    expect(r.pendingReason).toMatch(/confiance/);
  });

  it('route et marque traite quand confiance suffisante et type routable', async () => {
    const pipeline: Pipeline = {
      classifier: fixedClassifier({
        type: 'sinistre',
        sousType: 'auto',
        confiance: 0.95,
        dataExtraite: {},
      }),
      router,
      confidenceThreshold: 0.8,
    };
    const r = await processEmail(email, pipeline);
    expect(r.statut).toBe('traite');
    expect(r.routing?.departement).toBe('SINISTRES AUTO');
  });

  it('pending_review pour un non_identifie', async () => {
    const pipeline: Pipeline = {
      classifier: fixedClassifier({
        type: 'non_identifie',
        sousType: null,
        confiance: 0.2,
        dataExtraite: {},
      }),
      router,
      confidenceThreshold: 0.8,
    };
    const r = await processEmail(email, pipeline);
    expect(r.statut).toBe('pending_review');
    expect(r.pendingReason).toMatch(/non identifie/);
  });
});

describe('dry-run stub sur les fixtures', () => {
  const pipeline: Pipeline = {
    classifier: new StubClassifier(),
    router,
    confidenceThreshold: 0.8,
  };

  it('classe correctement au moins 7/8 fixtures', async () => {
    let correct = 0;
    for (const sample of SAMPLE_EMAILS) {
      const r = await processEmail(sample, pipeline);
      if (r.classification.type === sample.expectedType) correct++;
    }
    expect(correct).toBeGreaterThanOrEqual(7);
  });
});
