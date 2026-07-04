// courtage-pilot — classifieur base sur l'API Claude (sortie JSON stricte).
import Anthropic from '@anthropic-ai/sdk';
import type { ClassificationResult, RawEmail } from '../domain/types.js';
import type { Classifier } from './classifier.js';
import {
  CLASSIFICATION_JSON_SCHEMA,
  SYSTEM_PROMPT,
  buildUserPrompt,
} from './prompt.js';

export interface ClaudeClassifierOptions {
  apiKey?: string;
  model?: string;
  maxTokens?: number;
  /** Client injectable pour les tests. */
  client?: Anthropic;
}

export class ClaudeClassifier implements Classifier {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(opts: ClaudeClassifierOptions = {}) {
    this.client = opts.client ?? new Anthropic({ apiKey: opts.apiKey });
    this.model = opts.model ?? 'claude-opus-4-8';
    this.maxTokens = opts.maxTokens ?? 1024;
  }

  async classify(email: RawEmail): Promise<ClassificationResult> {
    // `output_config` (structured outputs) fait partie de l'API mais n'est pas
    // encore type dans le SDK installe : on caste le body pour le passer sur le fil.
    const params = {
      model: this.model,
      max_tokens: this.maxTokens,
      system: SYSTEM_PROMPT,
      // Sortie JSON garantie conforme au schema.
      output_config: {
        format: {
          type: 'json_schema',
          schema: CLASSIFICATION_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      },
      messages: [{ role: 'user', content: buildUserPrompt(email) }],
    };

    const response = await this.client.messages.create(
      params as unknown as Anthropic.MessageCreateParamsNonStreaming,
    );

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') {
      throw new Error(
        `Classification: reponse sans bloc texte (stop_reason=${response.stop_reason}).`,
      );
    }

    return parseClassification(textBlock.text);
  }
}

/** Parse et normalise la sortie JSON du modele. Exporte pour testabilite. */
export function parseClassification(raw: string): ClassificationResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`Classification: JSON invalide: ${(err as Error).message}`);
  }

  const confiance = typeof parsed.confiance === 'number' ? parsed.confiance : 0;

  return {
    type: parsed.type as ClassificationResult['type'],
    sousType: (parsed.sousType as string | null) ?? null,
    confiance: clamp01(confiance),
    dataExtraite:
      (parsed.dataExtraite as Record<string, unknown> | undefined) ?? {},
    justification:
      typeof parsed.justification === 'string' ? parsed.justification : undefined,
  };
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
