// courtage-pilot — implementation in-memory du repository (tests / dry-run offline).
import { randomUUID } from 'node:crypto';
import type {
  AffaireInput,
  AffaireRecord,
  EmailRepository,
  EmailTraiteInput,
  EmailTraiteRecord,
} from './repository.js';

export class InMemoryRepository implements EmailRepository {
  readonly emails: EmailTraiteRecord[] = [];
  readonly affaires: AffaireRecord[] = [];

  async saveEmailTraite(
    input: EmailTraiteInput,
  ): Promise<{ record: EmailTraiteRecord; created: boolean }> {
    const existing = this.emails.find(
      (e) => e.tenantId === input.tenantId && e.gmailMessageId === input.gmailMessageId,
    );
    if (existing) return { record: existing, created: false };

    const record: EmailTraiteRecord = { ...input, id: randomUUID(), createdAt: new Date() };
    this.emails.push(record);
    return { record, created: true };
  }

  async saveAffaire(input: AffaireInput): Promise<AffaireRecord> {
    const record: AffaireRecord = { ...input, id: randomUUID(), createdAt: new Date() };
    this.affaires.push(record);
    return record;
  }
}
