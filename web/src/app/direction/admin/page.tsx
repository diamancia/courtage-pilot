import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can, ROLE_LABELS, ROLES, type Role } from '@/lib/roles';
import { prisma } from '@/lib/prisma';
import { CAPACITES_DELEGABLES, labelCapacite } from '@/lib/droits';
import { BRANCHES } from '@/lib/products';
import { getReglage, PRODUIT_LABEL } from '@/lib/ventes-croisees';
import { enregistrerReglageVc } from '@/app/ventes-croisees/actions';
import {
  toggleDerogation,
  creerUtilisateur,
  toggleUtilisateur,
  accorderDelegation,
  retirerDelegation,
  approuverDemande,
  refuserDemande,
  fixerPerimetre,
} from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const session = (await getSession())!;
  // Habilitations = admin ET directeur commercial. La création de comptes reste à l'admin.
  if (!can(session.role, 'habilitations')) redirect('/direction/flux');
  const { ok, error } = await searchParams;
  const peutCreerComptes = can(session.role, 'admin');

  const [cabinets, users, demandes, delegations] = await Promise.all([
    prisma.cabinet.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { nom: 'asc' },
      include: { derogation: true },
    }),
    prisma.user.findMany({
      where: { tenantId: session.tenantId },
      orderBy: [{ actif: 'desc' }, { nom: 'asc' }],
      include: { cabinet: { select: { nom: true } } },
    }),
    prisma.demandeAutorisation.findMany({
      where: { tenantId: session.tenantId, statut: 'en_attente' },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.delegation.findMany({
      where: { tenantId: session.tenantId, actif: true },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { nom: true, email: true } } },
    }),
  ]);

  const reglageVc = await getReglage(session.tenantId);

  const flash: Record<string, string> = {
    derogation: 'Dérogation mise à jour.',
    user: 'Compte mis à jour.',
    delegation: 'Droit délégué mis à jour.',
    approuve: 'Demande approuvée : droit accordé.',
    refuse: 'Demande refusée.',
    perimetre: 'Périmètre de visibilité mis à jour.',
    vc_reglage: 'Réglage des ventes croisées enregistré.',
  };
  const cabinetsForSelect = cabinets;
  // Rôles réseau (voient les cabinets) — hors admin (qui voit toujours tout).
  const usersReseau = users.filter((u) => u.role !== 'admin' && can(u.role as Role, 'tousCabinets'));

  return (
    <>
      <div className="page-head">
        <h1>Administration</h1>
        <p>Environnement de test — dérogations d’envoi et vue des rôles. (Invisible des utilisateurs.)</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {flash[ok] ?? 'Fait.'}</p>}
      {error && <p className="badge danger" style={{ marginBottom: 16 }}>Erreur : {error}</p>}

      {/* ---------- Demandes d'autorisation en attente ---------- */}
      <section className="section" style={demandes.length ? { borderColor: 'var(--brand)' } : undefined}>
        <header>
          <h2>Demandes d’autorisation</h2>
          <span className="count">{demandes.length} en attente</span>
        </header>
        <div className="table-wrap">
          {demandes.length === 0 ? (
            <div className="empty">Aucune demande en attente.</div>
          ) : (
            <table>
              <thead>
                <tr><th>Demandeur</th><th>Droit demandé</th><th>Motif</th><th>Décision</th></tr>
              </thead>
              <tbody>
                {demandes.map((d) => (
                  <tr key={d.id}>
                    <td>{d.demandeurNom}</td>
                    <td>{labelCapacite(d.capability)}</td>
                    <td>{d.message ?? '—'}</td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <form action={approuverDemande}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="btn" style={{ padding: '4px 10px' }}>Approuver</button>
                      </form>
                      <form action={refuserDemande}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="btn ghost" style={{ padding: '4px 10px', color: 'var(--danger)' }}>Refuser</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ---------- Comptes nominatifs ---------- */}
      <section className="section">
        <header>
          <h2>Comptes (personnes)</h2>
          <span className="count">{users.length}</span>
        </header>
        {peutCreerComptes ? (
          <form action={creerUtilisateur} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, alignItems: 'flex-end' }}>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Nom de la personne *</span>
              <input name="nom" required placeholder="Ex: Karim Benani" />
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Rôle</span>
              <select name="role" defaultValue="charge_clientele">
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Cabinet (pour un rôle cabinet)</span>
              <select name="cabinetId" defaultValue="">
                <option value="">— (réseau)</option>
                {cabinetsForSelect.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
              </select>
            </label>
            <button type="submit" className="btn">Créer le compte</button>
          </form>
        ) : (
          <p style={{ padding: 16, margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            La création de comptes est réservée à l’administrateur. Vous pouvez en revanche
            accorder ou retirer des droits ci-dessous.
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Nom</th><th>Rôle</th><th>Cabinet</th><th>Droits délégués</th><th>État</th><th>Action</th></tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const dels = delegations.filter((d) => d.userId === u.id);
                return (
                  <tr key={u.id}>
                    <td>{u.nom ?? u.email}</td>
                    <td>{ROLE_LABELS[u.role as Role] ?? u.role}</td>
                    <td>{u.cabinet?.nom ?? '—'}</td>
                    <td style={{ display: 'grid', gap: 6 }}>
                      {dels.length === 0 ? <span className="badge neutral">aucun</span> : dels.map((d) => (
                        <span key={d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span className="badge ok">{labelCapacite(d.capability)}</span>
                          <form action={retirerDelegation}>
                            <input type="hidden" name="id" value={d.id} />
                            <button className="btn ghost" style={{ padding: '2px 6px', fontSize: 11 }}>retirer</button>
                          </form>
                        </span>
                      ))}
                      {/* Accorder un droit directement */}
                      <form action={accorderDelegation} style={{ display: 'flex', gap: 4 }}>
                        <input type="hidden" name="userId" value={u.id} />
                        <select name="capability" style={{ padding: '2px 6px', width: 'auto', fontSize: 12 }}>
                          {CAPACITES_DELEGABLES.map((c) => <option key={c.cap} value={c.cap}>{c.label}</option>)}
                        </select>
                        <button className="btn ghost" style={{ padding: '2px 8px', fontSize: 11 }}>+ accorder</button>
                      </form>
                    </td>
                    <td>{u.actif ? <span className="badge ok">actif</span> : <span className="badge neutral">désactivé</span>}</td>
                    <td>
                      {peutCreerComptes ? (
                        <form action={toggleUtilisateur}>
                          <input type="hidden" name="userId" value={u.id} />
                          <input type="hidden" name="actif" value={u.actif ? '0' : '1'} />
                          <button className="btn ghost" style={{ padding: '4px 10px' }}>{u.actif ? 'Désactiver' : 'Réactiver'}</button>
                        </form>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <header>
          <h2>Dérogations d’envoi par cabinet</h2>
          <span className="count">envoi sans validation, sauf dossiers critiques 🔴</span>
        </header>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cabinet</th>
                <th>Dérogation</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {cabinets.map((c) => {
                const actif = c.derogation?.actif ?? false;
                return (
                  <tr key={c.id}>
                    <td>{c.nom}</td>
                    <td>
                      {actif ? (
                        <span className="badge ok">active</span>
                      ) : (
                        <span className="badge neutral">désactivée</span>
                      )}
                    </td>
                    <td>
                      <form action={toggleDerogation}>
                        <input type="hidden" name="cabinetId" value={c.id} />
                        <input type="hidden" name="actif" value={actif ? '0' : '1'} />
                        <button className="btn ghost" style={{ padding: '4px 10px' }}>
                          {actif ? 'Retirer' : 'Accorder'}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------- Périmètre de visibilité (dérogation par cabinet) ---------- */}
      <section className="section">
        <header>
          <h2>Périmètre de visibilité (dérogation)</h2>
          <span className="count">quels cabinets chaque superviseur peut voir</span>
        </header>
        <p style={{ padding: '12px 16px 0', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Coché = autorisé. <strong>Aucune case cochée = accès à TOUS les cabinets</strong> (par défaut).
          S’applique aux écrans Flux et Top cabinets.
        </p>
        <div style={{ padding: 16, display: 'grid', gap: 16 }}>
          {usersReseau.length === 0 ? (
            <div className="empty">Aucun compte réseau à restreindre.</div>
          ) : (
            usersReseau.map((u) => (
              <form key={u.id} action={fixerPerimetre} style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <input type="hidden" name="userId" value={u.id} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{u.nom ?? u.email}</strong>
                  <span className="badge neutral">{ROLE_LABELS[u.role as Role] ?? u.role}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {u.perimetreCabinets.length === 0 ? 'voit tous les cabinets' : `restreint à ${u.perimetreCabinets.length} cabinet(s)`}
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '10px 0' }}>
                  {cabinets.map((c) => (
                    <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                      <input type="checkbox" name="cabinetId" value={c.id} defaultChecked={u.perimetreCabinets.includes(c.id)} style={{ width: 'auto' }} />
                      {c.ville ? `${c.ville} — ` : ''}{c.nom}
                    </label>
                  ))}
                </div>
                <button type="submit" className="btn ghost" style={{ padding: '4px 12px', fontSize: 12 }}>Enregistrer le périmètre</button>
              </form>
            ))
          )}
        </div>
      </section>

      {/* ---------- Ventes croisées : seuil d'éligibilité + produits ---------- */}
      <section className="section">
        <header>
          <h2>Ventes croisées (cross-sell)</h2>
          <span className="count">seuil de prime + produits proposables</span>
        </header>
        <p style={{ padding: '12px 16px 0', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Un client signé dont la <strong>prime cumulée dépasse le seuil</strong> devient éligible : l’appli
          propose alors au chargé de clientèle les produits ci-dessous qu’il ne détient pas encore.
        </p>
        <form action={enregistrerReglageVc} style={{ padding: 16, display: 'grid', gap: 14 }}>
          <label className="field" style={{ margin: 0, maxWidth: 260 }}>
            <span className="lbl">Seuil de prime (DH)</span>
            <input type="number" name="seuilPrime" min={0} step={100} defaultValue={reglageVc.seuilPrime} />
          </label>
          <div className="field" style={{ margin: 0 }}>
            <span className="lbl">Produits proposables en vente croisée</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
              {BRANCHES.flatMap((b) => b.produits).map((p) => (
                <label key={p.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input type="checkbox" name="produits" value={p.code} defaultChecked={reglageVc.produits.includes(p.code)} style={{ width: 'auto' }} />
                  {PRODUIT_LABEL[p.code] ?? p.label}
                </label>
              ))}
            </div>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" name="actif" defaultChecked={reglageVc.actif} style={{ width: 'auto' }} />
            Ventes croisées activées
          </label>
          <div><button type="submit" className="btn">Enregistrer le réglage</button></div>
        </form>
      </section>

      <section className="section">
        <header><h2>Rôles & niveaux d’accès</h2></header>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Rôle</th><th>Portée</th></tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r}>
                  <td>{ROLE_LABELS[r]}</td>
                  <td className="mono">
                    {[
                      can(r, 'injecter') && 'injecter',
                      can(r, 'leadsGerer') && 'leads',
                      can(r, 'dashboard') && 'dashboard',
                      can(r, 'validerEnvoi') && 'valider/envoyer',
                      can(r, 'repertoire') && 'répertoire',
                      can(r, 'derogations') && 'dérogations',
                      can(r, 'admin') && 'admin',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
