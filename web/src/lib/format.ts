// Helpers d'affichage FR — libellés lisibles pour les codes techniques.

/** Montant en dirhams, format FR (— si null/undefined ; 0 -> « 0 DH »). Source unique. */
export function formatDH(n: number | null | undefined): string {
  return n == null ? '—' : `${Math.round(n).toLocaleString('fr-FR')} DH`;
}

const TYPE_LABELS: Record<string, string> = {
  reporting_branche: 'Reporting branche',
  synergie_leads: 'Synergie / leads',
  reclamation: 'Réclamation',
  sinistre: 'Sinistre',
  souscription: 'Souscription',
  geste_commercial: 'Geste commercial',
  action_commerciale: 'Action commerciale',
  recouvrement: 'Recouvrement',
  reglement: 'Règlement',
  vip: 'VIP / prioritaire',
  non_identifie: 'Non identifié',
};

export function typeLabel(code: string): string {
  return TYPE_LABELS[code] ?? code;
}

const ORIGINE_FLUX_LABELS: Record<string, string> = {
  client: 'Client',
  compagnie: 'Compagnie',
  interne: 'Interne',
};
export function origineFluxLabel(code: string | null): string {
  if (!code) return '—';
  return ORIGINE_FLUX_LABELS[code] ?? code;
}

const STATUT_DEMANDE_LABELS: Record<string, string> = {
  nouveau: 'Nouveau',
  en_cours: 'En cours',
  pieces_a_ajouter: 'Pièces à ajouter',
  finalise: 'Finalisé',
};
export function statutDemandeLabel(code: string | null): string {
  if (!code) return '—';
  return STATUT_DEMANDE_LABELS[code] ?? code;
}

export function formatDateTime(d: Date | string | null): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatConfiance(c: number | null): string {
  if (c === null || c === undefined) return '—';
  return `${Math.round(c * 100)} %`;
}

/** Résumé court et lisible d'un JSON d'extraction (dataExtraite). */
export function summarizeExtract(data: unknown): string {
  if (!data || typeof data !== 'object') return '—';
  const obj = data as Record<string, unknown>;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined || v === '') continue;
    if (typeof v === 'object') continue;
    parts.push(`${k}: ${String(v)}`);
    if (parts.length >= 4) break;
  }
  return parts.length ? parts.join(' · ') : '—';
}
