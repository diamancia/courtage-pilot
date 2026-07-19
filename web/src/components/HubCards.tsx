import Link from 'next/link';
import type { ReactNode } from 'react';

// Grandes rubriques présentées en cartes visuelles colorées (accès direct + illustré).
// L'icône « parle » du contenu de la page (ex: Dashboard = graphique).

export type HubItem = {
  href: string;
  title: string;
  desc?: string;
  icon: IconKey;
  tone?: number; // 0..5 : choix du dégradé
  stat?: string; // mini-chiffre mis en avant (ex : « 210 000 DH · 45 dossiers »)
  cta?: string;  // libellé du bouton d'action (ex : « Voir le pipeline »)
};

const GRADIENTS = [
  'linear-gradient(135deg,#7c3aed,#c026d3)', // violet → magenta
  'linear-gradient(135deg,#2563eb,#7c3aed)', // bleu → violet
  'linear-gradient(135deg,#9333ea,#ec4899)', // violet → rose
  'linear-gradient(135deg,#2563eb,#06b6d4)', // bleu → cyan
  'linear-gradient(135deg,#f59e0b,#ef4444)', // canari → rouge
  'linear-gradient(135deg,#ec4899,#8b5cf6)', // rose → violet
];

type IconKey =
  | 'dashboard' | 'flux' | 'apporteurs' | 'envois' | 'repertoire'
  | 'admin' | 'injection' | 'leads' | 'commissions' | 'reception';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<IconKey, ReactNode> = {
  dashboard: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <rect x="8" y="26" width="6" height="14" rx="2" {...S} />
      <rect x="21" y="18" width="6" height="22" rx="2" {...S} />
      <rect x="34" y="10" width="6" height="30" rx="2" {...S} />
      <path d="M8 40h32" {...S} />
    </svg>
  ),
  flux: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <rect x="8" y="12" width="32" height="24" rx="4" {...S} />
      <path d="M8 20h9l3 5h8l3-5h9" {...S} />
    </svg>
  ),
  apporteurs: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <circle cx="18" cy="18" r="6" {...S} />
      <path d="M8 38c0-6 4-10 10-10s10 4 10 10" {...S} />
      <circle cx="34" cy="16" r="5" {...S} />
      <path d="M31 27c6 0 9 4 9 9" {...S} />
    </svg>
  ),
  envois: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path d="M40 10 6 22l13 5 5 13z" {...S} />
      <path d="M40 10 19 27" {...S} />
    </svg>
  ),
  repertoire: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <rect x="12" y="8" width="26" height="32" rx="3" {...S} />
      <path d="M12 16H8M12 24H8M12 32H8" {...S} />
      <circle cx="24" cy="21" r="4" {...S} />
      <path d="M18 33c0-4 3-6 6-6s6 2 6 6" {...S} />
    </svg>
  ),
  admin: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path d="M24 7 10 12v10c0 9 6 15 14 19 8-4 14-10 14-19V12z" {...S} />
      <path d="m18 23 4 4 8-9" {...S} />
    </svg>
  ),
  injection: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path d="M9 11h30l-11 13v11l-8 4V24z" {...S} />
    </svg>
  ),
  leads: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <circle cx="24" cy="24" r="14" {...S} />
      <circle cx="24" cy="24" r="8" {...S} />
      <circle cx="24" cy="24" r="2.5" fill="currentColor" stroke="none" />
    </svg>
  ),
  commissions: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <circle cx="24" cy="24" r="15" {...S} />
      <path d="M18 30 30 18" {...S} />
      <circle cx="20" cy="20" r="2.5" {...S} />
      <circle cx="28" cy="28" r="2.5" {...S} />
    </svg>
  ),
  // Enveloppe avec flèche entrante = mails qui arrivent tout seuls.
  reception: (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path d="M8 22v14a3 3 0 0 0 3 3h26a3 3 0 0 0 3-3V22l-16 9z" {...S} />
      <path d="M24 6v12" {...S} />
      <path d="m19 13 5 5 5-5" {...S} />
    </svg>
  ),
};

export function HubCards({ items, layout = 'auto' }: { items: HubItem[]; layout?: 'auto' | 'modules' }) {
  return (
    <div className={layout === 'modules' ? 'hub-grid hub-grid--modules' : 'hub-grid'}>
      {items.map((it, i) => (
        <Link key={it.href} href={it.href} className="hub-card" style={{ backgroundImage: GRADIENTS[(it.tone ?? i) % GRADIENTS.length] }}>
          <span className="hub-ico">{ICONS[it.icon]}</span>
          <span className="hub-meta">
            <span className="hub-title">{it.title}</span>
            {it.desc && <span className="hub-desc">{it.desc}</span>}
          </span>
          {(it.stat || it.cta) && (
            <span className="hub-foot">
              {it.stat && <span className="hub-stat">{it.stat}</span>}
              {it.cta && <span className="hub-cta">{it.cta} →</span>}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}
