// courtage-pilot — contrat de persistance (source de verite = Postgres).
// Le pipeline reste pur ; c'est cette couche qui ecrit. Deux implementations :
// PrismaRepository (prod) et InMemoryRepository (tests / dry-run).
import type { ClassifiedType, EmailStatut } from '../domain/types.js';

/** Ligne EmailTraite a persister (miroir du modele Prisma, tenant_id obligatoire). */
export interface EmailTraiteInput {
  tenantId: string;
  gmailMessageId: string;
  cabinetId: string | null;
  typeClassifie: ClassifiedType;
  confiance: number;
  statut: EmailStatut;
  dataExtraite: Record<string, unknown>;
}

export interface EmailTraiteRecord extends EmailTraiteInput {
  id: string;
  createdAt: Date;
}

/** Ligne Affaire (creee pour reclamation | sinistre | souscription routes). */
export interface AffaireInput {
  tenantId: string;
  cabinetId: string;
  type: 'reclamation' | 'sinistre' | 'souscription';
  sousType: string | null;
  responsableId: string | null;
  statut: string;
}

export interface AffaireRecord extends AffaireInput {
  id: string;
  createdAt: Date;
}

export interface EmailRepository {
  /**
   * Enregistre un EmailTraite de facon idempotente sur (tenantId, gmailMessageId).
   * Retourne { record, created } — created=false si le mail existait deja.
   */
  saveEmailTraite(
    input: EmailTraiteInput,
  ): Promise<{ record: EmailTraiteRecord; created: boolean }>;

  /** Cree une Affaire liee (types reclamation/sinistre/souscription). */
  saveAffaire(input: AffaireInput): Promise<AffaireRecord>;
}
