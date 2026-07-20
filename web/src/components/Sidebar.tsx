'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ThemeToggle } from './ThemeToggle';

// Barre latérale gauche (espace cabinet). Menu vertical illustré, page active
// surlignée, et pied de barre avec identité + jour/nuit + déconnexion.

export type SideIcon =
  | 'dashboard' | 'prospects' | 'clients' | 'finances' | 'rapports' | 'parametres'
  | 'performance' | 'reception' | 'flux' | 'apporteurs' | 'envois' | 'repertoire' | 'admin' | 'taches' | 'courrier' | 'croise';

export type SideItem = {
  href: string;
  label: string;
  icon: SideIcon;
  disabled?: boolean;
  /** N'est actif que sur une correspondance exacte (utile pour l'accueil). */
  exact?: boolean;
};

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<SideIcon, ReactNode> = {
  dashboard: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="3" width="7" height="9" rx="1.5" {...S} />
      <rect x="14" y="3" width="7" height="5" rx="1.5" {...S} />
      <rect x="14" y="12" width="7" height="9" rx="1.5" {...S} />
      <rect x="3" y="16" width="7" height="5" rx="1.5" {...S} />
    </svg>
  ),
  prospects: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="7" {...S} />
      <path d="m20 20-3.5-3.5" {...S} />
    </svg>
  ),
  clients: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" {...S} />
      <path d="M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5" {...S} />
      <path d="M16 5.5a3 3 0 0 1 0 5.8M17.5 14.5c2.4.3 4 2.3 4 5" {...S} />
    </svg>
  ),
  finances: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" {...S} />
      <circle cx="12" cy="12" r="2.5" {...S} />
      <path d="M6 9v6M18 9v6" {...S} />
    </svg>
  ),
  rapports: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M6 3h9l4 4v14a0 0 0 0 1 0 0H6a0 0 0 0 1 0 0z" {...S} />
      <path d="M9 13v4M12 10v7M15 14v3" {...S} />
    </svg>
  ),
  parametres: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="3" {...S} />
      <path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" {...S} />
    </svg>
  ),
  performance: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M7 4h10v3a5 5 0 0 1-10 0z" {...S} />
      <path d="M17 5h2.5a2 2 0 0 1-2.5 2M7 5H4.5a2 2 0 0 0 2.5 2M12 12v3M9 20h6M10 17h4" {...S} />
    </svg>
  ),
  reception: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 11v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7l-8 4.5z" {...S} />
      <path d="M12 3v7M9 7.5l3 3 3-3" {...S} />
    </svg>
  ),
  flux: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" {...S} />
      <path d="M3 9h5l2 3h4l2-3h5" {...S} />
    </svg>
  ),
  apporteurs: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="9" cy="8" r="3" {...S} />
      <path d="M3.5 20c0-3.2 2.5-5.5 5.5-5.5s5.5 2.3 5.5 5.5" {...S} />
      <circle cx="17" cy="8.5" r="2.4" {...S} />
      <path d="M17 13c2.4 0 4 1.9 4 4.5" {...S} />
    </svg>
  ),
  envois: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M21 4 3 11l6 2.5L21 4z" {...S} />
      <path d="M21 4 9 13.5V20l3.5-4.2" {...S} />
    </svg>
  ),
  repertoire: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" {...S} />
      <path d="M5 8H3M5 12H3M5 16H3" {...S} />
      <circle cx="12" cy="10" r="2" {...S} />
      <path d="M9 16c0-2 1.5-3 3-3s3 1 3 3" {...S} />
    </svg>
  ),
  admin: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 3 5 6v5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" {...S} />
      <path d="m9 11 2 2 4-4" {...S} />
    </svg>
  ),
  taches: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" {...S} />
      <path d="m8 12 2.5 2.5L16 9" {...S} />
    </svg>
  ),
  courrier: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" {...S} />
      <path d="m3 7 9 6 9-6" {...S} />
    </svg>
  ),
  croise: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 7h7v3l-2-2M20 17h-7v-3l2 2" {...S} />
      <path d="M4 7c8 0 8 10 16 10M20 7C12 7 12 17 4 17" {...S} />
    </svg>
  ),
};

export function Sidebar({
  brandTop,
  brandSub,
  items,
  who,
}: {
  brandTop: string;
  brandSub?: string;
  items: SideItem[];
  who: { title: string; sub?: string };
}) {
  const path = usePathname();

  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <span className="sb-logo" aria-hidden="true">🛡️</span>
        <span className="sb-brand-txt">
          <span className="sb-brand-top">{brandTop}</span>
          {brandSub && <span className="sb-brand-sub">{brandSub}</span>}
        </span>
      </div>

      <nav className="side-nav">
        {items.map((it) => {
          const active = it.exact ? path === it.href : path === it.href || path.startsWith(`${it.href}/`);
          if (it.disabled) {
            return (
              <span key={it.label} className="side-link disabled" title="Bientôt disponible">
                <span className="side-ico">{ICONS[it.icon]}</span>
                <span className="side-label">{it.label}</span>
                <span className="side-soon">bientôt</span>
              </span>
            );
          }
          return (
            <Link key={it.href} href={it.href} className={`side-link${active ? ' active' : ''}`}>
              <span className="side-ico">{ICONS[it.icon]}</span>
              <span className="side-label">{it.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sb-foot">
        <div className="sb-who">
          <span className="sb-who-title">{who.title}</span>
          {who.sub && <span className="sb-who-sub">{who.sub}</span>}
        </div>
        <div className="sb-actions">
          <ThemeToggle />
          <a href="/logout" className="btn ghost sb-quit">Quitter</a>
        </div>
      </div>
    </aside>
  );
}
