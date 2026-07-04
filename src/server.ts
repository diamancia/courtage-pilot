// courtage-pilot — serveur Fastify (API MVP).
import Fastify, { type FastifyInstance } from 'fastify';
import { loadAppConfig, loadRoutingMatrix } from './config/index.js';
import { Router } from './routing/router.js';
import { ClaudeClassifier } from './classification/claude-classifier.js';
import { StubClassifier } from './classification/stub-classifier.js';
import type { Classifier } from './classification/classifier.js';
import { processEmail, type Pipeline } from './pipeline/process-email.js';
import type { RawEmail } from './domain/types.js';

export function buildServer(overrides: Partial<Pipeline> = {}): FastifyInstance {
  const cfg = loadAppConfig();
  const app = Fastify({ logger: { level: cfg.logLevel } });

  // Sans cle API on tombe sur le stub (utile en dev / CI).
  const defaultClassifier: Classifier = cfg.anthropicApiKey
    ? new ClaudeClassifier({ apiKey: cfg.anthropicApiKey, model: cfg.anthropicModel })
    : new StubClassifier();

  const pipeline: Pipeline = {
    classifier: overrides.classifier ?? defaultClassifier,
    router: overrides.router ?? new Router(loadRoutingMatrix()),
    confidenceThreshold: overrides.confidenceThreshold ?? cfg.confidenceThreshold,
  };

  app.get('/health', async () => ({ status: 'ok' }));

  // Schema de validation natif Fastify (raison du choix de Fastify).
  const emailSchema = {
    type: 'object',
    required: ['gmailMessageId', 'from', 'subject', 'body'],
    properties: {
      gmailMessageId: { type: 'string' },
      from: { type: 'string' },
      subject: { type: 'string' },
      body: { type: 'string' },
      receivedAt: { type: 'string' },
    },
  };

  app.post<{ Body: RawEmail }>(
    '/classify',
    { schema: { body: emailSchema } },
    async (req) => {
      const result = await processEmail(req.body, pipeline);
      return result;
    },
  );

  return app;
}

// Demarrage direct (pas en test).
const isMain = process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');
if (isMain) {
  const cfg = loadAppConfig();
  const app = buildServer();
  app
    .listen({ port: cfg.port, host: cfg.host })
    .then((addr) => app.log.info(`courtage-pilot ecoute sur ${addr}`))
    .catch((err) => {
      app.log.error(err);
      process.exit(1);
    });
}
