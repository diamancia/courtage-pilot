import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { indicateursCles } from '@/lib/indicateurs';
import { HubCards, type HubItem } from '@/components/HubCards';
import { IndicateursTete } from '@/components/IndicateursTete';

export const dynamic = 'force-dynamic';

export default async function DirectionAccueil() {
  const session = await getSession();
  if (!session) redirect('/login');

  const ind = await indicateursCles(session.tenantId); // réseau entier

  const items: HubItem[] = [];
  if (can(session.role, 'dashboard'))
    items.push({ href: '/direction/dashboard', title: 'Tableau de bord', desc: 'Chiffres clés et graphiques du réseau', icon: 'dashboard' });
  if (can(session.role, 'tousCabinets'))
    items.push({ href: '/direction/performance', title: 'Top cabinets', desc: 'Classement par filière prioritaire, produit, évolution ou TRO', icon: 'apporteurs', tone: 4 });
  items.push({ href: '/direction/reception', title: 'Réception auto', desc: 'Relever la boîte mail : les demandes arrivent toutes seules', icon: 'reception' });
  items.push({ href: '/direction/flux', title: 'Flux', desc: 'Toutes les demandes remontées des cabinets', icon: 'flux' });
  items.push({ href: '/direction/apporteurs', title: 'Apporteurs', desc: 'Portefeuille et commissions par personne', icon: 'apporteurs' });
  if (can(session.role, 'validerEnvoi'))
    items.push({ href: '/direction/envois', title: 'Validation & envoi', desc: 'Relire et envoyer les réponses', icon: 'envois' });
  if (can(session.role, 'repertoire'))
    items.push({ href: '/direction/repertoire', title: 'Répertoire', desc: 'Destinataires par compagnie et service', icon: 'repertoire' });
  if (can(session.role, 'habilitations'))
    items.push({ href: '/direction/admin', title: 'Administration', desc: 'Comptes, droits et dérogations', icon: 'admin' });

  return (
    <>
      <div className="page-head">
        <h1>Bonjour{session.userNom ? `, ${session.userNom}` : ''} 👋</h1>
        <p>Espace réseau — vos chiffres clés, puis les modules.</p>
      </div>

      <IndicateursTete ind={ind} />

      <HubCards items={items} />
    </>
  );
}
