import { describe, it, expect, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { ClaudeClassifier } from '../src/classification/claude-classifier.js';

/** Construit un faux client Anthropic dont messages.create renvoie `payload` en JSON. */
function fakeClient(payload: unknown, stopReason = 'end_turn'): Anthropic {
  return {
    messages: {
      create: vi.fn().mockResolvedValue({
        stop_reason: stopReason,
        content: [{ type: 'text', text: JSON.stringify(payload) }],
      }),
    },
  } as unknown as Anthropic;
}

const email = {
  gmailMessageId: 'm1',
  from: 'cab@x.ma',
  subject: 'Demande de devis RC Pro',
  body: 'Merci de me communiquer votre offre.',
};

describe('ClaudeClassifier', () => {
  it('parse la sortie du modele et la mappe en ClassificationResult', async () => {
    const client = fakeClient({
      type: 'souscription',
      sousType: null,
      confiance: 0.9,
      dataExtraite: { produit: 'RC Pro' },
    });
    const classifier = new ClaudeClassifier({ client });
    const result = await classifier.classify(email);

    expect(result.type).toBe('souscription');
    expect(result.confiance).toBe(0.9);
    expect(result.dataExtraite.produit).toBe('RC Pro');
  });

  it('appelle l API avec le bon modele et un schema JSON', async () => {
    const client = fakeClient({ type: 'sinistre', sousType: 'auto', confiance: 0.8, dataExtraite: {} });
    const createSpy = client.messages.create as unknown as ReturnType<typeof vi.fn>;
    const classifier = new ClaudeClassifier({ client, model: 'claude-opus-4-8' });
    await classifier.classify(email);

    const arg = createSpy.mock.calls[0]![0];
    expect(arg.model).toBe('claude-opus-4-8');
    expect(arg.output_config.format.type).toBe('json_schema');
  });

  it('leve une erreur si la reponse ne contient pas de bloc texte', async () => {
    const client = {
      messages: {
        create: vi.fn().mockResolvedValue({ stop_reason: 'refusal', content: [] }),
      },
    } as unknown as Anthropic;
    const classifier = new ClaudeClassifier({ client });
    await expect(classifier.classify(email)).rejects.toThrow(/sans bloc texte/);
  });
});
