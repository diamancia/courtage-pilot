import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { estRoleReseau, estRoleCabinet, can, ROLE_LABELS } from '@/lib/roles';
import { CAPACITES_DELEGABLES } from '@/lib/droits';
import { Sidebar, type SideItem } from '@/components/Sidebar';
import { DemandeAutorisationFooter } from '@/components/DemandeAutorisationFooter';

// Espace réseau : animateur, responsable_reseau, directeur, admin. Barre latérale.
export default async function DirectionLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!estRoleReseau(session.role)) {
    // Un rôle purement cabinet n'a rien à faire ici.
    redirect(estRoleCabinet(session.role) ? '/cabinet' : '/login');
  }

  const nav: SideItem[] = [{ href: '/direction', label: 'Accueil', icon: 'dashboard', exact: true }];
  nav.push({ href: '/direction/taches', label: 'Tâches & entretiens', icon: 'taches' });
  nav.push({ href: '/direction/rapports-activite', label: 'Rapports d’activité', icon: 'courrier' });
  if (can(session.role, 'dashboard')) nav.push({ href: '/direction/dashboard', label: 'Tableau de bord', icon: 'rapports' });
  if (can(session.role, 'tousCabinets')) nav.push({ href: '/direction/performance', label: 'Top cabinets', icon: 'performance' });
  nav.push({ href: '/direction/reception', label: 'Réception auto', icon: 'reception' });
  nav.push({ href: '/direction/flux', label: 'Flux', icon: 'flux' });
  nav.push({ href: '/direction/apporteurs', label: 'Apporteurs', icon: 'apporteurs' });
  if (can(session.role, 'validerEnvoi')) nav.push({ href: '/direction/envois', label: 'Validation & envoi', icon: 'envois' });
  if (can(session.role, 'repertoire')) nav.push({ href: '/direction/repertoire', label: 'Répertoire', icon: 'repertoire' });
  if (can(session.role, 'habilitations')) nav.push({ href: '/direction/admin', label: 'Administration', icon: 'admin' });

  return (
    <div className="app-shell">
      <Sidebar
        brandTop="Réseau AFMA"
        brandSub="Espace réseau"
        items={nav}
        who={{
          title: session.userNom ?? ROLE_LABELS[session.role],
          sub: ROLE_LABELS[session.role],
        }}
      />
      <div className="app-main">
        <main className="container">{children}</main>
        <DemandeAutorisationFooter named={Boolean(session.userId)} delegables={CAPACITES_DELEGABLES} />
      </div>
    </div>
  );
}
