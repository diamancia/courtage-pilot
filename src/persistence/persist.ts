// courtage-pilot — ecriture d'un ProcessedEmail vers la persistance.
// Separe du pipeline pur (src/pipeline) : ici les effets de bord DB.
import type { ProcessedEmail } from '../domain/types.js';
import type { AffaireRecord, EmailRepository, EmailTraiteRecord } from './repository.js';

/** Contexte tenant/cabinet resolu en amont (routage OAuth, mapping expediteur). */
export interface PersistContext {
  tenantId: string;
  cabinetId: string | null;
}

export interface PersistResult {
  email: EmailTraiteRecord;
  emailCreated: boolean;
  affaire: AffaireRecord | null;
}

const AFFAIRE_TYPES = new Set(['reclamation', 'sinistre', 'souscription']);

/**
 * Persiste un mail traite :
 *  - toujours un EmailTraite (idempotent sur gmailMessageId) ;
 *  - une Affaire si le type est reclamation/sinistre/souscription, statut=traite,
 *    routage abouti et cabinet connu.
 */
export async function persistProcessedEmail(
  processed: ProcessedEmail,
  ctx: PersistContext,
  repo: EmailRepository,
): Promise<PersistResult> {
  const { classification, statut } = processed;

  const { record: email, created: emailCreated } = await repo.saveEmailTraite({
    tenantId: ctx.tenantId,
    gmailMessageId: processed.email.gmailMessageId,
    cabinetId: ctx.cabinetId,
    typeClassifie: classification.type,
    confiance: classification.confiance,
    statut,
    dataExtraite: classification.dataExtraite,
  });

  let affaire: AffaireRecord | null = null;

  // Une Affaire n'est creee qu'une seule fois (si l'email vient d'etre cree),
  // pour un type "affaire", route et rattache a un cabinet.
  const isAffaireType = AFFAIRE_TYPES.has(classification.type);
  if (emailCreated && isAffaireType && statut === 'traite' && ctx.cabinetId && processed.routing) {
    affaire = await repo.saveAffaire({
      tenantId: ctx.tenantId,
      cabinetId: ctx.cabinetId,
      type: classification.type as 'reclamation' | 'sinistre' | 'souscription',
      sousType: processed.routing.sousType,
      responsableId: null,
      statut: 'ouvert',
    });
  }

  return { email, emailCreated, affaire };
}
