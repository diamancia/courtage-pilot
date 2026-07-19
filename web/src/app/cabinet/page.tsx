import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { claudeDisponible } from '@/lib/qualify';
import { listCompagnies } from '@/lib/tenant';
import { typeLabel, formatDateTime } from '@/lib/format';
import { InjectionForm } from './InjectionForm';

export const dynamic = 'force-dynamic';

function statutBadge(statut: string) {
  if (statut === 'traite') return <span className="badge ok">traité</span>;
  if (statut === 'pending_review') return <span className="badge warn">à revoir</span>;
  return <span className="badge neutral">{statut}</span>;
}

export default async function CabinetHome({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const session = (await getSession())!;
  const { ok, error } = await searchParams;

  // L'admin (sans cabinet) supervise ; l'injection exige un rôle rattaché à un cabinet.
  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Espace cabinet</h1>
        <p>Connectez-vous en tant que commercial cabinet pour injecter des flux.</p>
      </div>
    );
  }

  const [emails, compagnies] = await Promise.all([
    prisma.emailTraite.findMany({
      where: { tenantId: session.tenantId, cabinetId: session.cabinetId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, typeClassifie: true, statut: true, confiance: true, createdAt: true },
    }),
    listCompagnies(session.tenantId),
  ]);

  return (
    <>
      <div className="page-head">
        <h1>Espace cabinet — {session.cabinetNom}</h1>
        <p>Qualifiez un flux reçu : proposition automatique, correction manuelle, puis remontée à la Direction.</p>
      </div>

      {ok === 'envoye' && (
        <p className="badge ok" style={{ marginBottom: 16 }}>
          ✓ Flux injecté et <strong>envoyé directement</strong> (dérogation active — hors dossiers critiques).
        </p>
      )}
      {ok === '1' && (
        <p className="badge ok" style={{ marginBottom: 16 }}>
          ✓ Flux injecté et remonté à la Direction (mail préparé, en attente de validation).
        </p>
      )}
      {error === 'vide' && (
        <p className="badge danger" style={{ marginBottom: 16 }}>
          Renseignez au moins un objet ou un corps de message.
        </p>
      )}

      <InjectionForm
        cabinetNom={session.cabinetNom ?? 'Cabinet'}
        claudeDispo={claudeDisponible()}
        compagnies={compagnies}
      />

      <section className="section" style={{ marginTop: 24 }}>
        <header>
          <h2>Flux injectés par ce cabinet</h2>
          <span className="count">{emails.length} récents</span>
        </header>
        <div className="table-wrap">
          {emails.length === 0 ? (
            <div className="empty">Aucun flux injecté pour l’instant.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Injecté le</th>
                  <th>Type</th>
                  <th>Confiance</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDateTime(e.createdAt)}</td>
                    <td>{typeLabel(e.typeClassifie)}</td>
                    <td>{e.confiance != null ? `${Math.round(e.confiance * 100)} %` : '—'}</td>
                    <td>{statutBadge(e.statut)}</td>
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
