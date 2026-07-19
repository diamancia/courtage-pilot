import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { prisma } from '@/lib/prisma';
import { boiteSurveillee } from '@/lib/gmail';
import { claudeDisponible } from '@/lib/qualify';
import { typeLabel, formatDateTime } from '@/lib/format';
import { releverBoite } from './actions';

export const dynamic = 'force-dynamic';

function ilYa(jours: number): string {
  const d = new Date();
  d.setDate(d.getDate() - jours);
  return d.toISOString().slice(0, 10);
}

function origineBadge(o: string | null) {
  const map: Record<string, string> = { client: 'ok', compagnie: 'warn', interne: 'neutral' };
  return <span className={`badge ${map[o ?? ''] ?? 'neutral'}`}>{o ?? '—'}</span>;
}

export default async function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ importes?: string; ignores?: string; err?: string; depuis?: string }>;
}) {
  const session = (await getSession())!;
  if (!can(session.role, 'tousCabinets')) redirect('/direction/flux');
  const { importes, ignores, err, depuis } = await searchParams;

  const boite = boiteSurveillee();

  // Mails reçus automatiquement (ingestion Gmail = sans cabinet rattaché).
  const recus = await prisma.emailTraite.findMany({
    where: { tenantId: session.tenantId, cabinetId: null },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: { id: true, typeClassifie: true, statut: true, origineFlux: true, confiance: true, createdAt: true, dataExtraite: true },
  });

  const champ = (d: unknown, k: string): string => {
    if (d && typeof d === 'object' && k in (d as Record<string, unknown>)) {
      const v = (d as Record<string, unknown>)[k];
      return typeof v === 'string' ? v : '';
    }
    return '';
  };

  return (
    <>
      <div className="page-head">
        <h1>Réception automatique des mails</h1>
        <p>L’application lit la boîte du réseau, devine le type de chaque demande, la classe selon l’expéditeur et prépare le transfert vers le bon service.</p>
      </div>

      {!boite && (
        <p className="badge danger" style={{ marginBottom: 16 }}>
          Gmail n’est pas configuré (variables GOOGLE_* / GMAIL_ADDRESS manquantes).
        </p>
      )}
      {importes !== undefined && !err && (
        <p className="badge ok" style={{ marginBottom: 16 }}>
          ✓ Relevé terminé : <strong>&nbsp;{importes} nouveau(x) mail(s) importé(s)</strong>
          {ignores && Number(ignores) > 0 ? ` · ${ignores} déjà connu(s), ignoré(s)` : ''}
        </p>
      )}
      {err === 'date' && <p className="badge danger" style={{ marginBottom: 16 }}>Choisissez une date valide.</p>}
      {err && err !== 'date' && (
        <p className="badge danger" style={{ marginBottom: 16 }}>Problème pendant le relevé : {err}</p>
      )}

      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">Boîte surveillée</div>
          <div className="value" style={{ fontSize: 15, wordBreak: 'break-all' }}>{boite ?? '—'}</div>
        </div>
        <div className="kpi">
          <div className="label">Mails reçus (auto)</div>
          <div className="value">{recus.length}</div>
        </div>
        <div className="kpi">
          <div className="label">Tri automatique</div>
          <div className="value" style={{ fontSize: 15 }}>{claudeDisponible() ? 'IA Claude' : 'Mots-clés'}</div>
        </div>
      </div>

      <section className="section">
        <header>
          <h2>Relever la boîte</h2>
          <span className="count">les mails déjà importés sont ignorés</span>
        </header>
        <form action={releverBoite} style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Mails reçus depuis le</span>
            <input type="date" name="depuis" defaultValue={depuis ?? ilYa(7)} required />
          </label>
          <label className="field" style={{ margin: 0, maxWidth: 140 }}>
            <span className="lbl">Nombre max</span>
            <input name="max" inputMode="numeric" defaultValue={20} />
          </label>
          <button type="submit" className="btn" disabled={!boite}>Relever maintenant</button>
        </form>
        <p style={{ padding: '0 16px 16px', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          💡 Commencez par une date récente et un petit nombre : la boîte contient beaucoup d’anciens mails.
          Chaque mail importé apparaît dans <strong>Flux</strong>, et son transfert préparé dans <strong>Envois</strong>.
        </p>
      </section>

      <section className="section">
        <header>
          <h2>Derniers mails reçus automatiquement</h2>
          <span className="count">{recus.length}</span>
        </header>
        <div className="table-wrap">
          {recus.length === 0 ? (
            <div className="empty">Aucun mail importé pour l’instant. Lancez un relevé ci-dessus.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Reçu le</th><th>Expéditeur</th><th>Objet</th>
                  <th>Origine</th><th>Type deviné</th><th>Confiance</th><th>Statut</th><th>Transfert vers</th>
                </tr>
              </thead>
              <tbody>
                {recus.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDateTime(e.createdAt)}</td>
                    <td className="mono">{champ(e.dataExtraite, 'expediteurEmail') || '—'}</td>
                    <td className="wrap">{champ(e.dataExtraite, 'objet') || '—'}</td>
                    <td>{origineBadge(e.origineFlux)}</td>
                    <td>{typeLabel(e.typeClassifie)}</td>
                    <td>{e.confiance != null ? `${Math.round(e.confiance * 100)} %` : '—'}</td>
                    <td>
                      {e.statut === 'traite' ? (
                        <span className="badge ok">traité</span>
                      ) : (
                        <span className="badge warn">à revoir</span>
                      )}
                    </td>
                    <td className="mono">{champ(e.dataExtraite, 'destinataireEmail') || '—'}</td>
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
