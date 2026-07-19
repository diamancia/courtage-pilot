import 'server-only';
import { qualifierParMotsCles, estCritique } from './keywords';

// Qualification d'un flux (objet + corps). 2 moteurs : "mots-clés" (offline, partagé
// avec le live client via keywords.ts) et "claude" (API, optionnel). Sortie = PROPOSITION.

export const CLASSIF_TYPES = [
  'reporting_branche',
  'synergie_leads',
  'reclamation',
  'sinistre',
  'souscription',
  'geste_commercial',
  'action_commerciale',
  // types critiques ajoutés (flag rouge) :
  'recouvrement',
  'reglement',
  'vip',
] as const;
export type ClassifType = (typeof CLASSIF_TYPES)[number] | 'non_identifie';

export type Moteur = 'mots-cles' | 'claude';

export type Proposition = {
  type: ClassifType;
  sousType: string | null;
  confiance: number;
  critique: boolean;
  justification: string;
  moteur: Moteur;
  repli?: boolean;
};

export function qualifierMotsCles(objet: string, corps: string): Proposition {
  const r = qualifierParMotsCles(objet, corps);
  return {
    type: r.type as ClassifType,
    sousType: r.sousType,
    confiance: r.confiance,
    critique: r.critique,
    justification: r.justification,
    moteur: 'mots-cles',
  };
}

export function claudeDisponible(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function qualifierClaude(objet: string, corps: string): Promise<Proposition> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ...qualifierMotsCles(objet, corps), repli: true };

  const model = process.env.ANTHROPIC_MODEL ?? 'claude-opus-4-8';
  const system =
    "Tu es un agent de qualification d'emails pour un réseau d'assurance. " +
    'Classe le mail dans exactement un de ces types : ' +
    CLASSIF_TYPES.join(', ') +
    ", ou non_identifie si confiance < 0.8. Réponds UNIQUEMENT en JSON strict : " +
    '{"type": string, "sousType": string|null, "confiance": number, "justification": string}.';
  const user = `Objet: ${objet}\n\nCorps:\n${corps}`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model, max_tokens: 400, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const data = (await res.json()) as { content?: { text?: string }[] };
    const raw = data.content?.[0]?.text ?? '';
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as {
      type: string;
      sousType: string | null;
      confiance: number;
      justification: string;
    };
    const type = (CLASSIF_TYPES as readonly string[]).includes(json.type)
      ? (json.type as ClassifType)
      : 'non_identifie';
    return {
      type,
      sousType: json.sousType ?? null,
      confiance: typeof json.confiance === 'number' ? json.confiance : 0.5,
      critique: estCritique(type),
      justification: json.justification || 'Classé par Claude.',
      moteur: 'claude',
    };
  } catch {
    return { ...qualifierMotsCles(objet, corps), repli: true };
  }
}

export async function qualifier(objet: string, corps: string, moteur: Moteur): Promise<Proposition> {
  return moteur === 'claude' ? qualifierClaude(objet, corps) : qualifierMotsCles(objet, corps);
}
