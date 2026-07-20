import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { estRoleCabinet, estRoleReseau, ROLE_LABELS } from '@/lib/roles';
import { CAPACITES_DELEGABLES } from '@/lib/droits';
import { Sidebar, type SideItem } from '@/components/Sidebar';
import { DemandeAutorisationFooter } from '@/components/DemandeAutorisationFooter';

// Espace cabinet : charge_clientele, responsable_cabinet, admin. Barre latérale.
export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!estRoleCabinet(session.role)) {
    redirect(estRoleReseau(session.role) ? '/direction/flux' : '/login');
  }

  const nav: SideItem[] = [
    { href: '/cabinet/accueil', label: 'Tableau de bord', icon: 'dashboard' },
    { href: '/cabinet/taches', label: 'Tâches & alertes', icon: 'taches' },
    { href: '/cabinet/rapports-activite', label: 'Rapports d’activité', icon: 'courrier' },
    { href: '/cabinet/leads', label: 'Gestion prospects', icon: 'prospects' },
    { href: '/cabinet/clients', label: 'Gestion clients', icon: 'clients' },
    { href: '/cabinet/ventes-croisees', label: 'Ventes croisées', icon: 'croise' },
    { href: '/cabinet/affaires', label: 'Finances & commissions', icon: 'finances' },
    { href: '/cabinet/rapports', label: 'Graphiques & indicateurs', icon: 'rapports' },
    { href: '/cabinet/parametres', label: 'Paramètres', icon: 'parametres', disabled: true },
  ];

  return (
    <div className="app-shell">
      <Sidebar
        brandTop={session.cabinetNom ?? 'Cabinet'}
        brandSub="Espace cabinet"
        items={nav}
        who={{
          title: session.userNom ?? ROLE_LABELS[session.role],
          sub: session.cabinetNom ?? ROLE_LABELS[session.role],
        }}
      />
      <div className="app-main">
        <main className="container">{children}</main>
        <DemandeAutorisationFooter named={Boolean(session.userId)} delegables={CAPACITES_DELEGABLES} />
      </div>
    </div>
  );
}
