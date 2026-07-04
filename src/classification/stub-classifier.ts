// courtage-pilot — classifieur heuristique (mots-cles) pour dry-run offline / tests.
// NE PAS utiliser en prod : sert uniquement a faire tourner le pipeline sans cle API.
import type { ClassificationResult, ClassifiedType, RawEmail } from '../domain/types.js';
import { NON_IDENTIFIE } from '../domain/types.js';
import type { Classifier } from './classifier.js';

interface Rule {
  type: ClassifiedType;
  sousType: string | null;
  keywords: RegExp;
  confiance: number;
}

// Ordre = priorite (reclamation avant sinistre car plus specifique).
const RULES: Rule[] = [
  {
    type: 'reclamation',
    sousType: null,
    keywords: /\b(reclamation|conteste|contestation|rejet|accord exceptionnel)\b/i,
    confiance: 0.85,
  },
  {
    type: 'geste_commercial',
    sousType: null,
    keywords: /\bgeste commercial|prolongation|vehicule de remplacement|vhr\b/i,
    confiance: 0.86,
  },
  {
    type: 'sinistre',
    sousType: null,
    keywords: /\bsinistre|dossier sinistre|investigation|declaration/i,
    confiance: 0.84,
  },
  {
    type: 'souscription',
    sousType: null,
    keywords: /\bdevis|cotation|rabais|souscription|nouvelle affaire|taux/i,
    confiance: 0.83,
  },
  {
    type: 'synergie_leads',
    sousType: null,
    keywords: /\blead|prospect|bancassurance|apporteur|crescendo/i,
    confiance: 0.82,
  },
  {
    type: 'action_commerciale',
    sousType: null,
    keywords: /\bcompte-rendu|visite|campagne|plan d'action|challenge/i,
    confiance: 0.81,
  },
  {
    type: 'reporting_branche',
    sousType: null,
    keywords: /\breporting|statistiques|\bstat\b|mult|reporting branche/i,
    confiance: 0.8,
  },
];

/** Detecte une branche/sous-type sommaire. */
function detectSousType(text: string): string | null {
  if (/\bauto|automobile|vhl|vehicule\b/i.test(text)) return 'auto';
  if (/\bat\b|accident du travail|revisable/i.test(text)) return 'at';
  if (/\bmaladie|sante|medical/i.test(text)) return 'maladie';
  if (/\bincendie|risques divers|\brt\b/i.test(text)) return 'incendie_rt';
  return null;
}

export class StubClassifier implements Classifier {
  async classify(email: RawEmail): Promise<ClassificationResult> {
    const text = `${email.subject}\n${email.body}`;
    const sousType = detectSousType(text);

    for (const rule of RULES) {
      if (rule.keywords.test(text)) {
        return {
          type: rule.type,
          sousType: rule.type === 'reclamation' ? null : sousType,
          confiance: rule.confiance,
          dataExtraite: { from: email.from, subject: email.subject },
          justification: `stub: mot-cle "${rule.type}"`,
        };
      }
    }

    return {
      type: NON_IDENTIFIE,
      sousType: null,
      confiance: 0.3,
      dataExtraite: { from: email.from, subject: email.subject },
      justification: 'stub: aucun mot-cle reconnu',
    };
  }
}
