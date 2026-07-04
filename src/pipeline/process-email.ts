// courtage-pilot — orchestration du traitement d'un mail :
// classification -> seuil de confiance -> routage -> decision de persistance.
//
// Cette couche est PURE (pas d'ecriture DB/Sheets ici). Le mode dry-run se
// contente d'appeler processEmail et d'afficher le ProcessedEmail obtenu.
import { applyConfidenceThreshold, type Classifier } from '../classification/classifier.js';
import type { Router } from '../routing/router.js';
import {
  NON_IDENTIFIE,
  type EmailStatut,
  type ProcessedEmail,
  type RawEmail,
} from '../domain/types.js';

export interface Pipeline {
  classifier: Classifier;
  router: Router;
  confidenceThreshold: number;
}

/**
 * Traite un mail de bout en bout (sans effet de bord).
 * - non_identifie (ou confiance < seuil) -> pending_review, pas de routage.
 * - sinon -> traite, avec decision de routage (ou pending_review si non routable).
 */
export async function processEmail(
  email: RawEmail,
  pipeline: Pipeline,
): Promise<ProcessedEmail> {
  const { classifier, router, confidenceThreshold } = pipeline;

  const rawClassification = await classifier.classify(email);
  const classification = applyConfidenceThreshold(rawClassification, confidenceThreshold);

  // Cas 1 : non identifie / confiance insuffisante -> review humaine.
  if (classification.type === NON_IDENTIFIE) {
    return {
      email,
      classification,
      statut: 'pending_review',
      routing: null,
      pendingReason:
        rawClassification.type === NON_IDENTIFIE
          ? 'type non identifie par la classification'
          : `confiance ${rawClassification.confiance.toFixed(2)} < seuil ${confidenceThreshold}`,
    };
  }

  // Cas 2 : type connu -> routage.
  const routing = router.route(classification);
  const statut: EmailStatut = routing ? 'traite' : 'pending_review';

  return {
    email,
    classification,
    statut,
    routing,
    pendingReason: routing ? undefined : 'aucun departement configure pour ce type/sous-type',
  };
}
