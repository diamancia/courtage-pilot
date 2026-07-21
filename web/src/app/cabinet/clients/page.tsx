import { redirect } from 'next/navigation';
import { formatDH } from '@/lib/format';
import { requireSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { getOptions, LISTE } from '@/lib/options';
import { PRODUIT_LABEL } from '@/lib/products';

export const dynamic = 'force-dynamic';



// Gestion clients (v1) : un « client » = un prospect signé (lead au statut « réalisé »).
// Une vraie section clients (contrats, renouvellements) viendra plus tard.
export default async function ClientsPage() {
  const session = await requireSession();

  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Gestion clients</h1>
        <p>Connectez-vous avec un rôle rattaché à un cabinet pour voir les clients.</p>
      </div>
    );
  }

  const sources = await getOptions(session.tenantId, LISTE.sourceLead);
  const sourceLabel = (code: string | null) =>
    code ? (sources.find((s) => s.valeur === code)?.label ?? code) : '—';

  const clients = await prisma.lead.findMany({
    where: { tenantId: session.tenantId, cabinetId: session.cabinetId, statut: 'realise' },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  });

  const totalCa = clients.reduce((s, c) => s + (c.montantPotentiel ?? 0), 0);

  return (
    <>
      <div className="page-head">
        <h1>Gestion clients — {session.cabinetNom}</h1>
        <p>Vos prospects signés. Un prospect passe ici automatiquement quand son statut devient « réalisé ».</p>
      </div>

      <div className="kpi-grid kpi-grid--4">
        <div className="kpi"><div className="label">👤 Clients signés</div><div className="value">{clients.length}</div></div>
        <div className="kpi"><div className="label">💰 CA signé (cumulé)</div><div className="value">{formatDH(totalCa)}</div></div>
      </div>

      <section className="section">
        <header><h2>Clients</h2><span className="count">{clients.length}</span></header>
        <div className="table-wrap">
          {clients.length === 0 ? (
            <div className="empty">
              Aucun client signé pour l’instant. Passez un prospect au statut « réalisé » dans « Gestion prospects »
              et il apparaîtra ici.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Nom client</th>
                  <th>Contact</th>
                  <th>Produit</th>
                  <th>Prime</th>
                  <th>Source</th>
                  <th>Signé le</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id}>
                    <td>{c.nom}</td>
                    <td>{c.contact ?? '—'}{c.telephone ? <div className="mono" style={{ fontSize: 11 }}>{c.telephone}</div> : null}</td>
                    <td>{c.produitVise ? (PRODUIT_LABEL[c.produitVise] ?? c.produitVise) : '—'}</td>
                    <td><span className="money">{formatDH(c.montantPotentiel)}</span></td>
                    <td>{sourceLabel(c.source)}</td>
                    <td>{c.updatedAt.toLocaleDateString('fr-FR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
