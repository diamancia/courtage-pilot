// courtage-pilot — interface de classification + application du seuil de confiance.
import { NON_IDENTIFIE, type ClassificationResult, type RawEmail } from '../domain/types.js';

/**
 * Un classifieur transforme un mail brut en resultat de classification.
 * Implementations : ClaudeClassifier (prod), StubClassifier (tests/dry-run offline).
 */
export interface Classifier {
  classify(email: RawEmail): Promise<ClassificationResult>;
}

/**
 * Applique le seuil de confiance : si confiance < seuil, le type est ramene a
 * non_identifie (le mail partira en pending_review, jamais ecrit direct en DB).
 * Ne modifie pas l'objet d'origine.
 */
export function applyConfidenceThreshold(
  result: ClassificationResult,
  threshold: number,
): ClassificationResult {
  if (result.type !== NON_IDENTIFIE && result.confiance < threshold) {
    return { ...result, type: NON_IDENTIFIE };
  }
  return result;
}
