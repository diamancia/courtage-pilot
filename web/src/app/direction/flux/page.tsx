import Link from 'next/link';
import { getSession } from '@/lib/session';
import { getFluxData } from '@/lib/flux';
import { perimetreDe } from '@/lib/perimetre';
import { estCritique } from '@/lib/keywords';
import { ORIGINE_FLUX_OPTIONS, STATUT_DEMANDE_OPTIONS } from '@/lib/products';
import { typeLabel, formatDateTime, origineFluxLabel } from '@/lib/format';
import { updateStatutDemande } from '../actions';

// Toujours frais : on lit l'état réel de Supabase à chaque affichage.
export const dynamic = 'force-dynamic';

function statutBadge(statut: string) {
  if (statut === 'traite') return <span className="badge ok">traité</span>;
  if (statut === 'pending_review') return <span className="badge warn">à revoir</span>;
  if (statut === 'ouvert') return <span className="badge ok">ouvert</span>;
  return <span className="badge neutral">{statut}</span>;
}

export default async function FluxPage({
  searchParams,
}: {
  searchParams: Promise<{ origine?: string; ok?: string }>;
}) {
  const session = (await getSession())!; // garanti par le layout
  const { origine, ok } = await searchParams;
  const origineActive = ORIGINE_FLUX_OPTIONS.some((o) => o.code === origine) ? origine! : null;
  const perimetre = await perimetreDe(session);
  const { emails, affaires, kpis, typeBreakdown } = await getFluxData(session.tenantId, origineActive, perimetre);

  return (
    <>
      <div className="page-head">
        <h1>Table de contrôle des flux</h1>
        <p>
          Vue Direction — mails classifiés et affaires générées, lus en direct depuis la base
          Supabase.
        </p>
      </div>

      {ok === 'statut' && (
        <p className="badge ok" style={{ marginBottom: 16 }}>✓ Statut de la demande mis à jour.</p>
      )}

      {/* Filtre par origine d'envoi du flux */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <Link href="/direction/flux" className={`chip${!origineActive ? ' active' : ''}`}>
          Tous
        </Link>
        {ORIGINE_FLUX_OPTIONS.map((o) => (
          <Link
            key={o.code}
            href={`/direction/flux?origine=${o.code}`}
            className="chip"
            style={origineActive === o.code ? { borderColor: 'var(--brand)', color: 'var(--brand)' } : undefined}
          >
            {o.label}
          </Link>
        ))}
      </div>

      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">Mails traités</div>
          <div className="value">{kpis.emailsTotal}</div>
        </div>
        <div className={`kpi${kpis.pendingCount > 0 ? ' alert' : ''}`}>
          <div className="label">À revoir</div>
          <div className="value">{kpis.pendingCount}</div>
        </div>
        <div className="kpi">
          <div className="label">Affaires</div>
          <div className="value">{kpis.affairesTotal}</div>
        </div>
        <div className="kpi">
          <div className="label">Types distincts</div>
          <div className="value">{kpis.typesDistincts}</div>
        </div>
      </div>

      {typeBreakdown.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
          {typeBreakdown.map((t) => (
            <span key={t.type} className="chip">
              {typeLabel(t.type)} · <strong style={{ marginLeft: 4 }}>{t.count}</strong>
            </span>
          ))}
        </div>
      )}

      {/* ---- Mails classifiés ---- */}
      <section className="section">
        <header>
          <h2>Mails classifiés</h2>
          <span className="count">{emails.length} récents</span>
        </header>
        <div className="table-wrap">
          {emails.length === 0 ? (
            <div className="empty">
              Aucun mail en base. Lance <code className="mono">npm run demo:persist</code> à la
              racine pour injecter les fixtures.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Reçu le</th>
                  <th>Origine</th>
                  <th>Type</th>
                  <th>Statut</th>
                  <th>Cabinet</th>
                  <th>Réf. dossier</th>
                  <th>Statut demande</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDateTime(e.createdAt)}</td>
                    <td>
                      <span className="badge neutral">{origineFluxLabel(e.origineFlux)}</span>
                    </td>
                    <td>
                      {estCritique(e.typeClassifie) && (
                        <span className="badge danger" style={{ marginRight: 6 }}>🔴</span>
                      )}
                      {typeLabel(e.typeClassifie)}
                    </td>
                    <td>{statutBadge(e.statut)}</td>
                    <td>{e.cabinet?.nom ?? '—'}</td>
                    <td className="mono">{e.referenceDossier ?? '—'}</td>
                    <td>
                      <form action={updateStatutDemande} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input type="hidden" name="emailId" value={e.id} />
                        <select
                          name="statutDemande"
                          defaultValue={e.statutDemande}
                          style={{ padding: '4px 8px', width: 'auto' }}
                        >
                          {STATUT_DEMANDE_OPTIONS.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="btn ghost" style={{ padding: '4px 10px' }}>
                          MAJ
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ---- Affaires générées ---- */}
      <section className="section">
        <header>
          <h2>Affaires générées</h2>
          <span className="count">{affaires.length} récentes</span>
        </header>
        <div className="table-wrap">
          {affaires.length === 0 ? (
            <div className="empty">Aucune affaire encore générée.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Créée le</th>
                  <th>Type</th>
                  <th>Sous-type</th>
                  <th>Origine</th>
                  <th>Statut</th>
                  <th>Cabinet</th>
                </tr>
              </thead>
              <tbody>
                {affaires.map((a) => (
                  <tr key={a.id}>
                    <td>{formatDateTime(a.createdAt)}</td>
                    <td>{typeLabel(a.type)}</td>
                    <td>{a.sousType ?? '—'}</td>
                    <td>{a.origine ?? '—'}</td>
                    <td>{statutBadge(a.statut)}</td>
                    <td>{a.cabinet?.nom ?? '—'}</td>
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
