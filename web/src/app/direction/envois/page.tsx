import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { prisma } from '@/lib/prisma';
import { estCritique } from '@/lib/keywords';
import { typeLabel, formatDateTime } from '@/lib/format';
import { modifierReponse, validerReponse, envoyerReponse, rejeterReponse } from '../actions';

export const dynamic = 'force-dynamic';

function statutBadge(statut: string) {
  const map: Record<string, string> = {
    brouillon: 'neutral',
    valide: 'warn',
    envoye: 'ok',
    rejete: 'danger',
  };
  return <span className={`badge ${map[statut] ?? 'neutral'}`}>{statut}</span>;
}

export default async function EnvoisPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; msg?: string }>;
}) {
  const session = (await getSession())!;
  if (!can(session.role, 'validerEnvoi')) redirect('/direction/flux');
  const { ok, error, msg } = await searchParams;
  const tenantId = session.tenantId;

  const [aTraiter, historique, nbBrouillon, nbValide, nbEnvoye] = await Promise.all([
    prisma.reponseAuto.findMany({
      where: { tenantId, statut: { in: ['brouillon', 'valide'] } },
      orderBy: { createdAt: 'desc' },
      include: {
        emailTraite: { select: { typeClassifie: true, statut: true, cabinet: { select: { nom: true } } } },
      },
    }),
    prisma.reponseAuto.findMany({
      where: { tenantId, statut: { in: ['envoye', 'rejete'] } },
      orderBy: { updatedAt: 'desc' },
      take: 15,
      include: { emailTraite: { select: { typeClassifie: true, cabinet: { select: { nom: true } } } } },
    }),
    prisma.reponseAuto.count({ where: { tenantId, statut: 'brouillon' } }),
    prisma.reponseAuto.count({ where: { tenantId, statut: 'valide' } }),
    prisma.reponseAuto.count({ where: { tenantId, statut: 'envoye' } }),
  ]);

  // Critiques en tête.
  const tri = [...aTraiter].sort(
    (a, b) => Number(estCritique(b.emailTraite.typeClassifie)) - Number(estCritique(a.emailTraite.typeClassifie)),
  );

  const flash: Record<string, string> = {
    modifie: 'Modifications enregistrées.',
    valide: 'Réponse validée (prête à envoyer).',
    envoye: 'Réponse envoyée par e-mail. ✉️',
    envoye_simule: 'Marqué envoyé (adresse fictive @pilote.test — aucun e-mail réel n’est parti).',
    rejete: 'Réponse rejetée.',
  };

  return (
    <>
      <div className="page-head">
        <h1>Validation & envoi</h1>
        <p>Le directeur relit, édite, transfère et envoie les réponses préparées. Les dossiers 🔴 critiques passent obligatoirement ici.</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {flash[ok] ?? 'Fait.'}</p>}
      {error === 'destinataire' && (
        <p className="badge danger" style={{ marginBottom: 16 }}>Renseignez un destinataire avant d’envoyer.</p>
      )}
      {error === 'gmail' && (
        <p className="badge danger" style={{ marginBottom: 16 }}>
          Envoi impossible : {msg || 'erreur Gmail.'} — la réponse reste en attente, corrigez et réessayez.
        </p>
      )}

      <div className="kpi-grid">
        <div className={`kpi${nbBrouillon > 0 ? ' alert' : ''}`}>
          <div className="label">À valider</div>
          <div className="value">{nbBrouillon}</div>
        </div>
        <div className="kpi">
          <div className="label">Validées</div>
          <div className="value">{nbValide}</div>
        </div>
        <div className="kpi">
          <div className="label">Envoyées</div>
          <div className="value">{nbEnvoye}</div>
        </div>
      </div>

      {tri.length === 0 ? (
        <section className="section">
          <div className="empty">Aucune réponse en attente. 🎉</div>
        </section>
      ) : (
        tri.map((r) => {
          const crit = estCritique(r.emailTraite.typeClassifie);
          return (
            <section className="section" key={r.id} style={crit ? { borderColor: 'var(--danger)' } : undefined}>
              <header>
                <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {crit && <span className="badge danger">🔴 critique</span>}
                  {typeLabel(r.emailTraite.typeClassifie)}
                  <span className="count">· {r.emailTraite.cabinet?.nom ?? '—'}</span>
                </h2>
                <span>{statutBadge(r.statut)}</span>
              </header>
              <form style={{ padding: 16, display: 'grid', gap: 12 }}>
                <input type="hidden" name="id" value={r.id} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <label className="field" style={{ margin: 0 }}>
                    <span className="lbl">Destinataire (modifier = transférer)</span>
                    <input name="destinataireEmail" defaultValue={r.destinataireEmail ?? ''} placeholder="destinataire@compagnie" />
                  </label>
                  <label className="field" style={{ margin: 0 }}>
                    <span className="lbl">Objet</span>
                    <input name="objet" defaultValue={r.objet ?? ''} />
                  </label>
                </div>
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Message</span>
                  <textarea name="contenu" defaultValue={r.contenu} rows={9} style={{ fontFamily: 'ui-monospace, Menlo, monospace' }} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn ghost" formAction={modifierReponse}>Enregistrer</button>
                  {r.statut === 'brouillon' && (
                    <button type="submit" className="btn ghost" formAction={validerReponse}>Valider</button>
                  )}
                  <button type="submit" className="btn" formAction={envoyerReponse}>Envoyer</button>
                  <button type="submit" className="btn ghost" formAction={rejeterReponse} style={{ marginLeft: 'auto', color: 'var(--danger)' }}>Rejeter</button>
                </div>
              </form>
            </section>
          );
        })
      )}

      <section className="section">
        <header>
          <h2>Historique récent</h2>
          <span className="count">{historique.length}</span>
        </header>
        <div className="table-wrap">
          {historique.length === 0 ? (
            <div className="empty">Rien d’envoyé ou rejeté pour l’instant.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Le</th>
                  <th>Type</th>
                  <th>Cabinet</th>
                  <th>Destinataire</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {historique.map((h) => (
                  <tr key={h.id}>
                    <td>{formatDateTime(h.envoyeLe ?? h.updatedAt)}</td>
                    <td>{typeLabel(h.emailTraite.typeClassifie)}</td>
                    <td>{h.emailTraite.cabinet?.nom ?? '—'}</td>
                    <td className="mono">{h.destinataireEmail ?? '—'}</td>
                    <td>{statutBadge(h.statut)}</td>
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
