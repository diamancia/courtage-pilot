import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { getDashboard } from '@/lib/dashboard';
import { BarList } from '@/components/BarList';

export const dynamic = 'force-dynamic';

const dh = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} DH`;

export default async function DashboardPage() {
  const session = (await getSession())!;
  if (!can(session.role, 'dashboard')) redirect('/direction/flux');
  const d = await getDashboard(session.tenantId);

  const tauxResolution = d.kpi.reclamTotal > 0 ? Math.round((d.kpi.reclamResolues / d.kpi.reclamTotal) * 100) : 0;

  return (
    <>
      <div className="page-head">
        <h1>Tableau de bord réseau</h1>
        <p>Synthèse à communiquer aux cabinets — affaires, pipeline, réclamations, CA par filière et par section.</p>
      </div>

      <div className="kpi-grid">
        <div className="kpi"><div className="label">Affaires réalisées</div><div className="value">{d.kpi.affairesTotal}</div></div>
        <div className={`kpi${d.kpi.opportunitesPipe > 0 ? '' : ''}`}><div className="label">Opportunités dans le pipe</div><div className="value">{d.kpi.opportunitesPipe}</div></div>
        <div className="kpi"><div className="label">Réclamations résolues</div><div className="value">{d.kpi.reclamResolues}<span style={{ fontSize: 14, color: 'var(--text-muted)' }}> / {d.kpi.reclamTotal}</span></div></div>
        <div className="kpi"><div className="label">Taux résolution</div><div className="value">{tauxResolution}%</div></div>
        <div className="kpi"><div className="label">CA réalisé</div><div className="value" style={{ fontSize: 22 }}>{dh(d.kpi.caRealise)}</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
        <section className="section">
          <header><h2>CA par filière</h2></header>
          <BarList data={d.caFiliere} format={dh} />
        </section>

        <section className="section">
          <header><h2>CA par section</h2></header>
          <BarList data={d.caSection} format={dh} />
        </section>

        <section className="section">
          <header><h2>Pipeline (leads par statut)</h2></header>
          <BarList data={d.leadsParStatut} />
        </section>

        <section className="section">
          <header><h2>Affaires par type</h2></header>
          <BarList data={d.affairesParType} />
        </section>

        <section className="section" style={{ gridColumn: '1 / -1' }}>
          <header><h2>Comparaison des cabinets (nombre d’affaires)</h2></header>
          <BarList data={d.affairesParCabinet} />
        </section>
      </div>
    </>
  );
}
