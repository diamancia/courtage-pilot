// courtage-pilot — mode --dry-run : traite les mails fixtures et affiche ce qui
// SERAIT ecrit (classification + routage), sans aucune ecriture DB/Sheets/Drive.
//
// Usage :
//   npm run dry-run                 (classifieur heuristique offline, defaut)
//   npm run dry-run -- --live       (vrai appel Claude API, requiert ANTHROPIC_API_KEY)
import { loadAppConfig, loadRoutingMatrix } from '../config/index.js';
import { Router } from '../routing/router.js';
import { StubClassifier } from '../classification/stub-classifier.js';
import { ClaudeClassifier } from '../classification/claude-classifier.js';
import type { Classifier } from '../classification/classifier.js';
import { processEmail, type Pipeline } from '../pipeline/process-email.js';
import { SAMPLE_EMAILS } from '../fixtures/sample-emails.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const live = args.includes('--live');
  const cfg = loadAppConfig();

  const classifier: Classifier = live
    ? new ClaudeClassifier({ apiKey: cfg.anthropicApiKey, model: cfg.anthropicModel })
    : new StubClassifier();

  const pipeline: Pipeline = {
    classifier,
    router: new Router(loadRoutingMatrix()),
    confidenceThreshold: cfg.confidenceThreshold,
  };

  console.log('=== courtage-pilot — DRY RUN (aucune ecriture) ===');
  console.log(`Classifieur : ${live ? 'Claude API (' + cfg.anthropicModel + ')' : 'stub heuristique offline'}`);
  console.log(`Seuil de confiance : ${cfg.confidenceThreshold}\n`);

  let correct = 0;
  let routed = 0;

  for (const sample of SAMPLE_EMAILS) {
    const result = await processEmail(sample, pipeline);
    const c = result.classification;
    const ok = c.type === sample.expectedType;
    if (ok) correct++;
    if (result.routing) routed++;

    console.log(`--- ${sample.gmailMessageId} : ${sample.subject}`);
    console.log(`    attendu   : ${sample.expectedType}`);
    console.log(
      `    classe    : ${c.type}${c.sousType ? '/' + c.sousType : ''} (conf ${c.confiance.toFixed(2)}) ${ok ? 'OK' : 'MISMATCH'}`,
    );
    console.log(`    statut    : ${result.statut}`);
    if (result.routing) {
      console.log(
        `    routage   : ${result.routing.departement} (delai ${result.routing.delaiCibleJours ?? 'n/a'}j)${result.routing.fallbackDefaut ? ' [fallback defaut]' : ''}`,
      );
    }
    if (result.pendingReason) console.log(`    review    : ${result.pendingReason}`);
    console.log('');
  }

  console.log('=== Resume ===');
  console.log(`Classification correcte : ${correct}/${SAMPLE_EMAILS.length}`);
  console.log(`Mails routes            : ${routed}/${SAMPLE_EMAILS.length}`);
}

main().catch((err) => {
  console.error('Dry-run erreur :', err);
  process.exit(1);
});
