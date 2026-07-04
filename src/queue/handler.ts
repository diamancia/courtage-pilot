// courtage-pilot — traitement d'un job "email" (logique pure, testable sans Redis).
import { processEmail, type Pipeline } from '../pipeline/process-email.js';
import { persistProcessedEmail, type PersistContext, type PersistResult } from '../persistence/persist.js';
import type { EmailRepository } from '../persistence/repository.js';
import type { RawEmail } from '../domain/types.js';

/** Payload d'un job de la file. Le tenant est toujours explicite (multi-tenant). */
export interface EmailJobData {
  tenantId: string;
  cabinetId: string | null;
  email: RawEmail;
}

export interface EmailJobDeps {
  pipeline: Pipeline;
  repo: EmailRepository;
}

export interface EmailJobResult extends PersistResult {
  statut: string;
  type: string;
}

/**
 * classification -> seuil -> routage (pur) puis persistance (effet de bord).
 * Fonction extraite du Worker pour etre testable directement.
 */
export async function handleEmailJob(
  data: EmailJobData,
  deps: EmailJobDeps,
): Promise<EmailJobResult> {
  const processed = await processEmail(data.email, deps.pipeline);

  const ctx: PersistContext = { tenantId: data.tenantId, cabinetId: data.cabinetId };
  const persisted = await persistProcessedEmail(processed, ctx, deps.repo);

  return {
    ...persisted,
    statut: processed.statut,
    type: processed.classification.type,
  };
}
