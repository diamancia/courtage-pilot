// courtage-pilot — implementation Prisma du repository (prod, Postgres source de verite).
import { PrismaClient, type Prisma } from '@prisma/client';
import type {
  AffaireInput,
  AffaireRecord,
  EmailRepository,
  EmailTraiteInput,
  EmailTraiteRecord,
} from './repository.js';

export class PrismaRepository implements EmailRepository {
  constructor(private readonly prisma: PrismaClient = new PrismaClient()) {}

  async saveEmailTraite(
    input: EmailTraiteInput,
  ): Promise<{ record: EmailTraiteRecord; created: boolean }> {
    // Idempotence sur l'index compose (tenantId, gmailMessageId).
    const existing = await this.prisma.emailTraite.findUnique({
      where: {
        tenantId_gmailMessageId: {
          tenantId: input.tenantId,
          gmailMessageId: input.gmailMessageId,
        },
      },
    });
    if (existing) return { record: toEmailRecord(existing, input), created: false };

    const created = await this.prisma.emailTraite.create({
      data: {
        tenantId: input.tenantId,
        gmailMessageId: input.gmailMessageId,
        cabinetId: input.cabinetId,
        typeClassifie: input.typeClassifie,
        confiance: input.confiance,
        statut: input.statut,
        dataExtraite: input.dataExtraite as Prisma.InputJsonValue,
      },
    });
    return { record: toEmailRecord(created, input), created: true };
  }

  async saveAffaire(input: AffaireInput): Promise<AffaireRecord> {
    const created = await this.prisma.affaire.create({
      data: {
        tenantId: input.tenantId,
        cabinetId: input.cabinetId,
        type: input.type,
        sousType: input.sousType,
        responsableId: input.responsableId,
        statut: input.statut,
      },
    });
    return { ...input, id: created.id, createdAt: created.createdAt };
  }
}

// Le row Prisma porte des champs Json/nullable typés large : on reconstruit le
// record du domaine a partir de l'input (types serres) + l'id/createdAt de la DB.
function toEmailRecord(
  row: { id: string; createdAt: Date },
  input: EmailTraiteInput,
): EmailTraiteRecord {
  return { ...input, id: row.id, createdAt: row.createdAt };
}
