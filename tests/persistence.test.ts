import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryRepository } from '../src/persistence/in-memory-repository.js';
import { persistProcessedEmail } from '../src/persistence/persist.js';
import { handleEmailJob } from '../src/queue/handler.js';
import { Router } from '../src/routing/router.js';
import { loadRoutingMatrix } from '../src/config/index.js';
import { StubClassifier } from '../src/classification/stub-classifier.js';
import type { Pipeline } from '../src/pipeline/process-email.js';
import type { ProcessedEmail } from '../src/domain/types.js';

const router = new Router(loadRoutingMatrix());
const ctx = { tenantId: 'tenant-1', cabinetId: 'cab-1' };

function processed(partial: Partial<ProcessedEmail>): ProcessedEmail {
  return {
    email: { gmailMessageId: 'g1', from: 'a@b.ma', subject: 's', body: 'b' },
    classification: { type: 'sinistre', sousType: 'auto', confiance: 0.95, dataExtraite: {} },
    statut: 'traite',
    routing: {
      type: 'sinistre',
      sousType: 'auto',
      departement: 'SINISTRES AUTO',
      delaiCibleJours: 3,
      fallbackDefaut: false,
    },
    ...partial,
  };
}

describe('persistProcessedEmail', () => {
  let repo: InMemoryRepository;
  beforeEach(() => {
    repo = new InMemoryRepository();
  });

  it('cree un EmailTraite et une Affaire pour un sinistre traite', async () => {
    const r = await persistProcessedEmail(processed({}), ctx, repo);
    expect(r.emailCreated).toBe(true);
    expect(r.affaire).not.toBeNull();
    expect(repo.emails).toHaveLength(1);
    expect(repo.affaires).toHaveLength(1);
    expect(repo.emails[0]!.tenantId).toBe('tenant-1');
  });

  it('est idempotent sur (tenantId, gmailMessageId)', async () => {
    await persistProcessedEmail(processed({}), ctx, repo);
    const second = await persistProcessedEmail(processed({}), ctx, repo);
    expect(second.emailCreated).toBe(false);
    expect(repo.emails).toHaveLength(1);
    expect(repo.affaires).toHaveLength(1); // pas de doublon d'affaire
  });

  it('ne cree pas d Affaire pour un pending_review', async () => {
    const p = processed({
      statut: 'pending_review',
      classification: { type: 'non_identifie', sousType: null, confiance: 0.3, dataExtraite: {} },
      routing: null,
    });
    const r = await persistProcessedEmail(p, ctx, repo);
    expect(r.affaire).toBeNull();
    expect(repo.emails).toHaveLength(1);
    expect(repo.emails[0]!.statut).toBe('pending_review');
  });

  it('ne cree pas d Affaire pour un type non-affaire (action_commerciale)', async () => {
    const p = processed({
      classification: { type: 'action_commerciale', sousType: null, confiance: 0.9, dataExtraite: {} },
      routing: {
        type: 'action_commerciale',
        sousType: null,
        departement: 'MARKETING',
        delaiCibleJours: 5,
        fallbackDefaut: true,
      },
    });
    const r = await persistProcessedEmail(p, ctx, repo);
    expect(r.affaire).toBeNull();
    expect(repo.affaires).toHaveLength(0);
  });
});

describe('handleEmailJob (end-to-end offline)', () => {
  const pipeline: Pipeline = {
    classifier: new StubClassifier(),
    router,
    confidenceThreshold: 0.8,
  };

  it('classe, route et persiste un mail depuis un job', async () => {
    const repo = new InMemoryRepository();
    const result = await handleEmailJob(
      {
        tenantId: 'tenant-1',
        cabinetId: 'cab-1',
        email: {
          gmailMessageId: 'j1',
          from: 'cab@x.ma',
          subject: 'Demande de devis RC Pro',
          body: 'Merci de me communiquer votre offre, cotation souhaitee.',
        },
      },
      { pipeline, repo },
    );
    expect(result.type).toBe('souscription');
    expect(result.statut).toBe('traite');
    expect(repo.emails).toHaveLength(1);
    expect(repo.affaires).toHaveLength(1); // souscription = type affaire
  });
});
