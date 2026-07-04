// courtage-pilot — file BullMQ + worker (branche Redis).
// La logique metier est dans handler.ts ; ici uniquement le cablage infra.
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { handleEmailJob, type EmailJobData, type EmailJobDeps } from './handler.js';

export const EMAIL_QUEUE_NAME = 'email-processing';

export function redisConnection(url = process.env.REDIS_URL ?? 'redis://localhost:6379'): ConnectionOptions {
  return { url } as unknown as ConnectionOptions;
}

/** File de production ou l'on pousse les mails a traiter. */
export function createEmailQueue(connection = redisConnection()): Queue<EmailJobData> {
  return new Queue<EmailJobData>(EMAIL_QUEUE_NAME, { connection });
}

/** Enqueue un mail (idempotence de traitement geree en aval par le repository). */
export async function enqueueEmail(queue: Queue<EmailJobData>, data: EmailJobData): Promise<void> {
  await queue.add('email', data, {
    jobId: `${data.tenantId}:${data.email.gmailMessageId}`, // dedoublonnage a l'entree
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  });
}

/** Demarre un worker BullMQ qui consomme la file et delegue a handleEmailJob. */
export function startEmailWorker(deps: EmailJobDeps, connection = redisConnection()): Worker<EmailJobData> {
  return new Worker<EmailJobData>(
    EMAIL_QUEUE_NAME,
    async (job) => handleEmailJob(job.data, deps),
    { connection },
  );
}
