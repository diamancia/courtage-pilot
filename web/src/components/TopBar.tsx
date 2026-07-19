import Link from 'next/link';
import type { Session } from '@/lib/session';
import { ROLE_LABELS, homePath } from '@/lib/roles';
import { ThemeToggle } from '@/components/ThemeToggle';

export type NavItem = { href: string; label: string };

export function TopBar({
  session,
  nav,
  active,
}: {
  session: Session;
  nav: NavItem[];
  active?: string;
}) {
  const roleLabel = ROLE_LABELS[session.role];
  const faceLabel = session.cabinetNom ? `${roleLabel} · ${session.cabinetNom}` : roleLabel;
  return (
    <header className="topbar">
      <Link href={homePath(session.role)} className="brand" style={{ textDecoration: 'none' }}>
        courtage<span>-pilot</span>
      </Link>
      <nav>
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className={active === n.href ? 'active' : ''}>
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="who">
        <ThemeToggle />
        <span className="chip">{faceLabel}</span>
        <a href="/logout" className="btn ghost" style={{ padding: '6px 12px' }}>
          Quitter
        </a>
      </div>
    </header>
  );
}
