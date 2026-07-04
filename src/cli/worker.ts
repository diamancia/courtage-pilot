// courtage-pilot — point d'entree du worker BullMQ (prod).
// Requiert REDIS_URL + DATABASE_URL + ANTHROPIC_API_KEY.
import { loadAppConfig, loadRoutingMatrix } from '../config/index.js';
import { Router } from '../routing/router.js';
import { ClaudeClassifier } from '../classification/claude-classifier.js';
import { StubClassifier } from '../classification/stub-classifier.js';
import type { Classifier } from '../classification/classifier.js';
import { PrismaRepository } from '../persistence/prisma-repository.js';
import { startEmailWorker } from '../queue/email-queue.js';
import type { Pipeline } from '../pipeline/process-email.js';

const cfg = loadAppConfig();

const classifier: Classifier = cfg.anthropicApiKey
  ? new ClaudeClassifier({ apiKey: cfg.anthropicApiKey, model: cfg.anthropicModel })
  : new StubClassifier();

const pipeline: Pipeline = {
  classifier,
  router: new Router(loadRoutingMatrix()),
  confidenceThreshold: cfg.confidenceThreshold,
};

const worker = startEmailWorker({ pipeline, repo: new PrismaRepository() });

worker.on('completed', (job, result) => {
  console.log(`[worker] job ${job.id} -> ${JSON.stringify(result?.type ?? '')} / ${result?.statut}`);
});
worker.on('failed', (job, err) => {
  console.error(`[worker] job ${job?.id} echoue :`, err.message);
});

console.log('[worker] courtage-pilot en ecoute sur la file email-processing');
