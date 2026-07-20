import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import {
  getReglage,
  clientsEligibles,
  PRODUIT_LABEL,
  STATUT_VC_BADGE,
} from '@/lib/ventes-croisees';
import { creerVenteCroisee, mettreAJourVc } from '@/app/ventes-croisees/actions';

export const dynamic = 'force-dynamic';

const FLASH: Record<string, string> = {
  vc_creee: 'Opportunité de vente croisée ouverte — elle remonte au responsable de cabinet.',
  vc_maj: 'Opportunité mise à jour.',
};
const ERREURS: Record<string, string> = {
  cabinet: 'Connectez-vous avec un rôle rattaché à un cabinet.',
  compte: 'Connectez-vous avec un compte nominatif (votre nom).',
  saisie: 'Client ou produit invalide.',
  droit: 'Opportunité introuvable.',
};

function dh(n: number | null | undefined) {
  return n ? `${Math.round(n).toLocaleString('fr-FR')} DH` : '—';
}
function prodLabel(code: string) {
  return PRODUIT_LABEL[code] ?? code;
}
function badge(statut: string) {
  const b = STATUT_VC_BADGE[statut] ?? STATUT_VC_BADGE.proposee;
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

export default async function VentesCroiseesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Ventes croisées</h1>
        <p>Connectez-vous avec un rôle rattaché à un cabinet pour voir les opportunités.</p>
      </div>
    );
  }
  const { ok, error } = await searchParams;

  const reglage = await getReglage(session.tenantId);
  const [eligibles, opportunites] = await Promise.all([
    clientsEligibles(session.tenantId, session.cabinetId, reglage),
    prisma.venteCroisee.findMany({
      where: { tenantId: session.tenantId, cabinetId: session.cabinetId },
      orderBy: [{ statut: 'asc' }, { createdAt: 'desc' }],
      take: 200,
      include: { creePar: { select: { nom: true, email: true } } },
    }),
  ]);

  const ouvertes = opportunites.filter((o) => o.statut === 'proposee' || o.statut === 'en_cours').length;

  return (
    <>
      <div className="page-head">
        <h1>Ventes croisées — {session.cabinetNom}</h1>
        <p>Proposez un produit complémentaire aux clients à fort potentiel, et suivez les opportunités.</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {FLASH[ok] ?? 'Fait.'}</p>}
      {error && <p className="badge danger" style={{ marginBottom: 16 }}>{ERREURS[error] ?? 'Erreur.'}</p>}

      <div className="kpi-grid kpi-grid--3" style={{ marginBottom: 20 }}>
        <div className="kpi"><div className="label">🎯 Clients éligibles</div><div className="value">{eligibles.length}</div></div>
        <div className="kpi"><div className="label">📨 Opportunités ouvertes</div><div className="value">{ouvertes}</div></div>
        <div className="kpi"><div className="label">💰 Seuil d’éligibilité</div><div className="value">{dh(reglage.seuilPrime)}</div></div>
      </div>

      {!reglage.actif && (
        <p className="badge warn" style={{ marginBottom: 16 }}>
          Les ventes croisées sont désactivées par l’administrateur.
        </p>
      )}

      {/* ============ Clients éligibles à proposer ============ */}
      <section className="section">
        <header>
          <h2>Clients éligibles</h2>
          <span className="count">prime cumulée ≥ {dh(reglage.seuilPrime)}</span>
        </header>
        {eligibles.length === 0 ? (
          <div className="empty">
            Aucun client éligible pour l’instant. Un client signé dont la prime cumulée dépasse{' '}
            {dh(reglage.seuilPrime)} apparaîtra ici avec les produits complémentaires à lui proposer.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Client</th><th>Prime cumulée</th><th>Produits détenus</th><th>À proposer</th>
                </tr>
              </thead>
              <tbody>
                {eligibles.map((c) => (
                  <tr key={c.ref}>
                    <td><strong>{c.nom}</strong></td>
                    <td><span className="money">{dh(c.primeTotale)}</span></td>
                    <td style={{ fontSize: 12 }}>
                      {c.produitsDetenus.length ? c.produitsDetenus.map(prodLabel).join(', ') : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {c.suggestions.map((p) => (
                          <details key={p}>
                            <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--brand)', fontWeight: 600 }}>
                              ➕ {prodLabel(p)}
                            </summary>
                            <form action={creerVenteCroisee} style={{ display: 'grid', gap: 6, padding: '8px 0', minWidth: 260 }}>
                              <input type="hidden" name="clientNom" value={c.nom} />
                              <input type="hidden" name="clientRef" value={c.ref} />
                              <input type="hidden" name="produitPropose" value={p} />
                              <input type="hidden" name="primeClient" value={c.primeTotale} />
                              <input type="hidden" name="produitsActuels" value={c.produitsDetenus.join(',')} />
                              <textarea
                                name="commentaire"
                                rows={3}
                                placeholder={`Pourquoi proposer ${prodLabel(p)} à ce client ? (besoin repéré, contexte, argument…)`}
                              />
                              <button className="btn" style={{ padding: '6px 12px', fontSize: 13 }}>
                                Ouvrir l’opportunité
                              </button>
                            </form>
                          </details>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ============ Opportunités (remontée responsable cabinet) ============ */}
      <section className="section">
        <header>
          <h2>Opportunités du cabinet</h2>
          <span className="count">{opportunites.length}</span>
        </header>
        {opportunites.length === 0 ? (
          <div className="empty">Aucune opportunité ouverte. Ouvrez-en une depuis la liste des clients éligibles ci-dessus.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Client</th><th>Produit proposé</th><th>Prime client</th>
                  <th>Ouverte par</th><th>Statut</th><th>Commentaire / suivi</th>
                </tr>
              </thead>
              <tbody>
                {opportunites.map((o) => (
                  <tr key={o.id}>
                    <td><strong>{o.clientNom}</strong></td>
                    <td>{prodLabel(o.produitPropose)}</td>
                    <td><span className="money">{dh(o.primeClient)}</span></td>
                    <td style={{ fontSize: 12 }}>{o.creePar.nom ?? o.creePar.email}<div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{o.createdAt.toLocaleDateString('fr-FR')}</div></td>
                    <td>{badge(o.statut)}</td>
                    <td className="wrap" style={{ whiteSpace: 'normal', minWidth: 240 }}>
                      {o.commentaire && <p style={{ fontSize: 12, whiteSpace: 'pre-wrap', margin: '0 0 6px' }}>{o.commentaire}</p>}
                      <details>
                        <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--brand)' }}>Mettre à jour…</summary>
                        <form action={mettreAJourVc} style={{ display: 'grid', gap: 6, padding: '8px 0' }}>
                          <input type="hidden" name="id" value={o.id} />
                          <select name="statut" defaultValue={o.statut}>
                            <option value="proposee">Proposée</option>
                            <option value="en_cours">En cours</option>
                            <option value="concretisee">Concrétisée</option>
                            <option value="abandonnee">Abandonnée</option>
                          </select>
                          <textarea name="commentaire" rows={2} placeholder="Ajouter / mettre à jour le commentaire…" />
                          <button className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }}>Enregistrer</button>
                        </form>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
