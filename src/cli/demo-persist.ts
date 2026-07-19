// courtage-pilot — demo end-to-end sur la vraie base Supabase :
// classification -> routage LU EN DB (DbRouter) -> persistance (PrismaRepository).
// Lancer : npm run demo:persist  (requiert DATABASE_URL + tables seedees).
import { PrismaClient } from '@prisma/client';
import { loadAppConfig } from '../config/index.js';
import { StubClassifier } from '../classification/stub-classifier.js';
import { applyConfidenceThreshold } from '../classification/classifier.js';
import { DbRouter, PrismaRoutingRuleRepository } from '../routing/db-router.js';
import { PrismaRepository } from '../persistence/prisma-repository.js';
import { persistProcessedEmail } from '../persistence/persist.js';
import { SAMPLE_EMAILS } from '../fixtures/sample-emails.js';
import { NON_IDENTIFIE, type EmailStatut, type ProcessedEmail } from '../domain/types.js';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const cfg = loadAppConfig();

  const tenant = await prisma.client.findUnique({ where: { codeUnique: 'PILOTE' } });
  if (!tenant) throw new Error('Tenant PILOTE introuvable — lance d\'abord npm run prisma:seed');

  const cabinet = await prisma.cabinet.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'DEMO' } },
    update: {},
    create: { tenantId: tenant.id, code: 'DEMO', nom: 'Cabinet Démo', type: 'demarcheur' },
  });

  const classifier = new StubClassifier();
  const router = new DbRouter(new PrismaRoutingRuleRepository(prisma));
  const repo = new PrismaRepository(prisma);

  let traites = 0;
  let affaires = 0;
  for (const sample of SAMPLE_EMAILS) {
    const raw = await classifier.classify(sample);
    const classification = applyConfidenceThreshold(raw, cfg.confidenceThreshold);
    const routing =
      classification.type === NON_IDENTIFIE ? null : await router.route(classification, tenant.id);
    const statut: EmailStatut =
      classification.type === NON_IDENTIFIE || !routing ? 'pending_review' : 'traite';

    const processed: ProcessedEmail = { email: sample, classification, statut, routing };
    const res = await persistProcessedEmail(
      processed,
      { tenantId: tenant.id, cabinetId: cabinet.id },
      repo,
    );
    if (statut === 'traite') traites++;
    if (res.affaire) affaires++;
    console.log(
      `  ${sample.gmailMessageId}: ${classification.type} -> ${routing?.departement ?? 'pending_review'} [${statut}]`,
    );
  }

  const nbEmails = await prisma.emailTraite.count({ where: { tenantId: tenant.id } });
  const nbAffaires = await prisma.affaire.count({ where: { tenantId: tenant.id } });
  console.log(`\n[demo] persiste sur Supabase : ${nbEmails} EmailTraite, ${nbAffaires} Affaire(s)`);
  console.log(`[demo] (cette execution : ${traites} traites, ${affaires} nouvelles affaires)`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error('[demo] erreur :', err);
    await prisma.$disconnect();
    process.exit(1);
  });
