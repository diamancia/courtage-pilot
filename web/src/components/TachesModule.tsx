import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import type { Session } from '@/lib/session';
import { ROLE_LABELS, rolesSubordonnes, can, type Role } from '@/lib/roles';
import { genererTachesAuto, type Signal } from '@/lib/signaux';
import { ACTIONS_CORRECTIVES } from '@/lib/actions-correctives';
import { cabinetsMemeVille } from '@/lib/hierarchie';
import { creerTache, demarrerTache, cloturerTache, annulerTache } from '@/app/taches/actions';

// Module Tâches & chaîne de rapports (partagé espace cabinet / réseau).
// Inspiré des standards du genre (Asana / Monday / tâches CRM) :
// statut · priorité · échéance · catégorie · compte-rendu de clôture.

const CATEGORIE_LABEL: Record<string, string> = {
  entretien: '🗣️ Entretien',
  relance: '📞 Relance',
  visite: '🚗 Visite',
  campagne: '📣 Campagne',
  reunion: '📅 Réunion',
  autre: '📌 Autre',
};

const STATUT_BADGE: Record<string, { label: string; cls: string }> = {
  a_faire: { label: 'À faire', cls: 'neutral' },
  en_cours: { label: 'En cours', cls: 'warn' },
  cloturee: { label: 'Clôturée', cls: 'ok' },
  annulee: { label: 'Annulée', cls: 'danger' },
};

const FLASH: Record<string, string> = {
  creee: 'Tâche affectée.',
  demarree: 'Tâche démarrée.',
  cloturee: 'Tâche clôturée — compte-rendu enregistré.',
  annulee: 'Tâche annulée.',
};

const ERREURS: Record<string, string> = {
  compte: 'Connectez-vous avec un compte nominatif (votre nom) pour utiliser les tâches.',
  titre: 'Le titre de la tâche est requis.',
  cible: 'Destinataire introuvable ou désactivé.',
  hierarchie: 'Vous ne pouvez affecter une tâche qu’aux personnes que vous supervisez.',
  droit: 'Action non autorisée sur cette tâche.',
  statut: 'Le statut de la tâche ne permet pas cette action.',
  compte_rendu: 'Le compte-rendu est obligatoire pour clôturer (grandes lignes + suites à donner).',
};

function fdate(d: Date | null) {
  return d ? d.toLocaleDateString('fr-FR') : '—';
}

function dh(n: number) {
  return `${Math.round(n).toLocaleString('fr-FR')} DH`;
}

// Lien « Ajouter à Google Calendar » (pré-rempli, sans OAuth : s'ouvre dans le
// navigateur de la personne, elle valide elle-même l'événement).
function lienGoogleCalendar(t: { titre: string; description: string | null; lieu: string | null; echeance: Date | null }) {
  if (!t.echeance) return null;
  const d = t.echeance;
  const pad = (n: number) => String(n).padStart(2, '0');
  const jour = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: t.titre,
    dates: `${jour}T100000/${jour}T110000`,
    details: t.description ?? '',
    ...(t.lieu ? { location: t.lieu } : {}),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

function badgeStatut(statut: string) {
  const b = STATUT_BADGE[statut] ?? STATUT_BADGE.a_faire;
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

export async function TachesModule({
  session,
  ok,
  error,
  personne,
}: {
  session: Session;
  ok?: string;
  error?: string;
  personne?: string;
}) {
  const nommee = Boolean(session.userId);

  // Signaux du réseau : détection + génération des tâches auto (rôles réseau).
  // Idempotent — pas de doublon tant qu'une tâche auto ouverte existe pour le cabinet.
  let signaux: Signal[] = [];
  let tachesAutoCreees = 0;
  if (can(session.role, 'tousCabinets')) {
    const r = await genererTachesAuto(session.tenantId);
    signaux = r.signaux;
    tachesAutoCreees = r.creees;
  }

  // Personnes que je supervise (pour affecter + chaîne de rapports).
  const rolesCibles = rolesSubordonnes(session.role);
  // Le responsable cabinet ne supervise que les cabinets de SA VILLE.
  const villeCabs =
    session.role === 'responsable_cabinet' && session.cabinetId
      ? await cabinetsMemeVille(session.tenantId, session.cabinetId)
      : null;
  const equipe = nommee
    ? await prisma.user.findMany({
        where: {
          tenantId: session.tenantId,
          actif: true,
          role: { in: rolesCibles },
          ...(villeCabs ? { cabinetId: { in: villeCabs } } : {}),
        },
        orderBy: [{ role: 'desc' }, { nom: 'asc' }],
        select: { id: true, nom: true, email: true, role: true, cabinet: { select: { nom: true } } },
      })
    : [];

  const [mesTaches, affectees, cabinets] = nommee
    ? await Promise.all([
        prisma.tache.findMany({
          where: { tenantId: session.tenantId, assigneAId: session.userId },
          orderBy: [{ statut: 'asc' }, { echeance: 'asc' }, { createdAt: 'desc' }],
          take: 100,
          include: { creePar: { select: { nom: true } }, cabinet: { select: { nom: true } } },
        }),
        prisma.tache.findMany({
          where: { tenantId: session.tenantId, creeParId: session.userId },
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: { assigneA: { select: { nom: true, email: true } }, cabinet: { select: { nom: true } } },
        }),
        prisma.cabinet.findMany({
          where: { tenantId: session.tenantId },
          orderBy: { nom: 'asc' },
          select: { id: true, nom: true, ville: true },
        }),
      ])
    : [[], [], []];

  const ouvertes = mesTaches.filter((t) => t.statut === 'a_faire' || t.statut === 'en_cours');
  const enRetard = ouvertes.filter((t) => t.echeance && t.echeance < new Date()).length;

  // Chaîne de rapports : stats par supervisé + détail d'une personne (?personne=id).
  const statsEquipe = await Promise.all(
    equipe.map(async (u) => {
      const [aFaire, cloturees, derniere] = await Promise.all([
        prisma.tache.count({ where: { tenantId: session.tenantId, assigneAId: u.id, statut: { in: ['a_faire', 'en_cours'] } } }),
        prisma.tache.count({ where: { tenantId: session.tenantId, assigneAId: u.id, statut: 'cloturee' } }),
        prisma.tache.findFirst({
          where: { tenantId: session.tenantId, assigneAId: u.id, statut: 'cloturee' },
          orderBy: { clotureeLe: 'desc' },
          select: { clotureeLe: true },
        }),
      ]);
      return { ...u, aFaire, cloturees, derniereCloture: derniere?.clotureeLe ?? null };
    }),
  );

  const personneDetail = personne ? equipe.find((u) => u.id === personne) : undefined;
  const tachesPersonne = personneDetail
    ? await prisma.tache.findMany({
        where: { tenantId: session.tenantId, assigneAId: personneDetail.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { creePar: { select: { nom: true } }, cabinet: { select: { nom: true } } },
      })
    : [];

  const base = '.'; // liens relatifs à la page courante

  return (
    <>
      <div className="page-head">
        <h1>Tâches & alertes</h1>
        <p>Vos tâches à traiter, celles que vous avez affectées, et le suivi des entretiens de votre équipe.</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {FLASH[ok] ?? 'Fait.'}</p>}
      {error && <p className="badge danger" style={{ marginBottom: 16 }}>{ERREURS[error] ?? 'Erreur.'}</p>}
      {!nommee && (
        <p className="badge warn" style={{ marginBottom: 16 }}>
          Vous êtes connecté sans compte nominatif : les tâches nécessitent un compte à votre nom
          (demandez-le à l’administrateur).
        </p>
      )}

      {nommee && (
        <div className="kpi-grid kpi-grid--3">
          <div className="kpi"><div className="label">📋 À traiter</div><div className="value">{ouvertes.length}</div></div>
          <div className={`kpi${enRetard > 0 ? ' alert' : ''}`}><div className="label">⏰ En retard</div><div className="value">{enRetard}</div></div>
          <div className="kpi"><div className="label">✅ Clôturées</div><div className="value">{mesTaches.filter((t) => t.statut === 'cloturee').length}</div></div>
        </div>
      )}

      {/* ============ Signaux du réseau (rôles réseau) ============ */}
      {signaux.length > 0 && (
        <section className="section" style={{ borderColor: 'rgba(192,39,31,0.35)' }}>
          <header>
            <h2>🚨 Signaux — chiffres en baisse</h2>
            <span className="count">
              {signaux.length} cabinet(s){tachesAutoCreees > 0 ? ` · ${tachesAutoCreees} tâche(s) auto créée(s)` : ''}
            </span>
          </header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Cabinet</th><th>CA {new Date().getFullYear()}</th><th>Même période {new Date().getFullYear() - 1}</th><th>Variation</th><th>Alerte remontée à</th></tr>
              </thead>
              <tbody>
                {signaux.map((s) => (
                  <tr key={s.cabinetId}>
                    <td><strong>{s.cabinetNom}</strong></td>
                    <td>{dh(s.caN)}</td>
                    <td>{dh(s.caN1)}</td>
                    <td><span className="badge danger">▼ {Math.abs(s.pct)} %</span></td>
                    <td>{ROLE_LABELS[s.niveau]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ padding: '10px 16px', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            Une tâche automatique « entretien à programmer » est affectée au bon niveau pour chaque signal.
            À la clôture, cochez les actions correctives convenues : elles deviennent des tâches de suivi pour le cabinet.
          </p>
        </section>
      )}

      {/* ============ Mes tâches ============ */}
      {nommee && (
        <section className="section">
          <header><h2>Mes tâches</h2><span className="count">{mesTaches.length}</span></header>
          <div className="table-wrap">
            {mesTaches.length === 0 ? (
              <div className="empty">Aucune tâche pour l’instant.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Tâche</th><th>Catégorie</th><th>Cabinet</th><th>De</th>
                    <th>Échéance</th><th>Priorité</th><th>Statut</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mesTaches.map((t) => (
                    <tr key={t.id}>
                      <td className="wrap" style={{ whiteSpace: 'normal', minWidth: 180 }}>
                        <strong>{t.titre}</strong>
                        {t.type === 'auto' && <span className="badge warn" style={{ marginLeft: 6 }}>auto</span>}
                        {t.description && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.description}</div>}
                        {t.lieu && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>📍 {t.lieu}</div>}
                        {t.origine && <div style={{ fontSize: 11, color: 'var(--danger)' }}>Signal : {t.origine}</div>}
                      </td>
                      <td>{t.categorie ? (CATEGORIE_LABEL[t.categorie] ?? t.categorie) : '—'}</td>
                      <td>{t.cabinet?.nom ?? '—'}</td>
                      <td>{t.creePar?.nom ?? (t.type === 'auto' ? 'Système' : '—')}</td>
                      <td style={{ color: t.echeance && t.echeance < new Date() && t.statut !== 'cloturee' ? 'var(--danger)' : undefined }}>
                        {fdate(t.echeance)}
                      </td>
                      <td>{t.priorite === 'haute' ? <span className="badge danger">Haute</span> : 'Normale'}</td>
                      <td>{badgeStatut(t.statut)}</td>
                      <td>
                        {t.statut === 'a_faire' && (
                          <form action={demarrerTache} style={{ display: 'inline' }}>
                            <input type="hidden" name="id" value={t.id} />
                            <button className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }}>▶ Démarrer</button>
                          </form>
                        )}
                        {t.categorie === 'reunion' && t.echeance && t.statut !== 'cloturee' && t.statut !== 'annulee' && (
                          <div style={{ marginTop: 4 }}>
                            <a href={lienGoogleCalendar(t) ?? '#'} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                              📅 Ajouter à Google Calendar
                            </a>
                          </div>
                        )}
                        {(t.statut === 'a_faire' || t.statut === 'en_cours') && (
                          <details style={{ marginTop: 4 }}>
                            <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--brand)' }}>✔ Clôturer…</summary>
                            <form action={cloturerTache} style={{ display: 'grid', gap: 6, padding: '8px 0', minWidth: 260 }}>
                              <input type="hidden" name="id" value={t.id} />
                              <textarea
                                name="compteRendu"
                                required
                                rows={4}
                                placeholder="Compte-rendu : grandes lignes de l’entretien, décisions, tâches à suivre…"
                              />
                              {t.type === 'auto' && (
                                <div style={{ display: 'grid', gap: 4 }}>
                                  <span style={{ fontSize: 12, fontWeight: 700 }}>Actions correctives convenues :</span>
                                  {Object.entries(ACTIONS_CORRECTIVES).map(([code, a]) => (
                                    <label key={code} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                                      <input type="checkbox" name="actions" value={code} style={{ width: 'auto' }} />
                                      {a.label}
                                    </label>
                                  ))}
                                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                    Chaque action cochée devient une tâche de suivi pour l’équipe du cabinet.
                                  </span>
                                </div>
                              )}
                              <button className="btn" style={{ padding: '6px 12px', fontSize: 12 }}>Clôturer avec compte-rendu</button>
                            </form>
                          </details>
                        )}
                        {t.statut === 'cloturee' && t.compteRendu && (
                          <details>
                            <summary style={{ cursor: 'pointer', fontSize: 12 }}>Voir compte-rendu</summary>
                            <p style={{ fontSize: 12, whiteSpace: 'pre-wrap', maxWidth: 300 }}>{t.compteRendu}</p>
                          </details>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* ============ Affecter une tâche ============ */}
      {nommee && equipe.length > 0 && (
        <section className="section">
          <header>
            <h2>Affecter une tâche</h2>
            <span className="count">à : {rolesCibles.map((r) => ROLE_LABELS[r]).join(' · ')}</span>
          </header>
          <form action={creerTache} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'flex-end' }}>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Titre *</span>
              <input name="titre" required placeholder="Ex: Entretien de recadrage T3" />
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Affectée à *</span>
              <select name="assigneAId" required defaultValue="">
                <option value="" disabled>—</option>
                {equipe.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nom ?? u.email} — {ROLE_LABELS[u.role as Role] ?? u.role}{u.cabinet ? ` (${u.cabinet.nom})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Catégorie</span>
              <select name="categorie" defaultValue="entretien">
                {Object.entries(CATEGORIE_LABEL).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Échéance</span>
              <input type="date" name="echeance" />
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Priorité</span>
              <select name="priorite" defaultValue="normale">
                <option value="normale">Normale</option>
                <option value="haute">Haute</option>
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Cabinet concerné</span>
              <select name="cabinetId" defaultValue={session.cabinetId ?? ''}>
                <option value="">—</option>
                {cabinets.map((c) => <option key={c.id} value={c.id}>{c.ville ? `${c.ville} — ` : ''}{c.nom}</option>)}
              </select>
            </label>
            <label className="field" style={{ margin: 0 }}>
              <span className="lbl">Lieu (réunion / entretien)</span>
              <input name="lieu" placeholder="Ex: agence Rabat, visio…" />
            </label>
            <label className="field" style={{ margin: 0, gridColumn: '1 / -1' }}>
              <span className="lbl">Objet / contenu</span>
              <textarea name="description" rows={2} placeholder="Objet de l’entretien, points à traiter, contexte chiffré…" />
            </label>
            <button type="submit" className="btn">Affecter la tâche</button>
          </form>
        </section>
      )}

      {/* ============ Suivi de mes affectations ============ */}
      {nommee && affectees.length > 0 && (
        <section className="section">
          <header><h2>Tâches que j’ai affectées</h2><span className="count">{affectees.length}</span></header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tâche</th><th>Affectée à</th><th>Cabinet</th><th>Échéance</th><th>Statut</th><th>Compte-rendu / action</th></tr>
              </thead>
              <tbody>
                {affectees.map((t) => (
                  <tr key={t.id}>
                    <td className="wrap" style={{ whiteSpace: 'normal', minWidth: 160 }}><strong>{t.titre}</strong></td>
                    <td>{t.assigneA.nom ?? t.assigneA.email}</td>
                    <td>{t.cabinet?.nom ?? '—'}</td>
                    <td>{fdate(t.echeance)}</td>
                    <td>{badgeStatut(t.statut)}</td>
                    <td>
                      {t.statut === 'cloturee' && t.compteRendu ? (
                        <details>
                          <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--brand)' }}>📄 Lire le compte-rendu</summary>
                          <p style={{ fontSize: 12, whiteSpace: 'pre-wrap', maxWidth: 320 }}>{t.compteRendu}</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Clôturée le {fdate(t.clotureeLe)}</p>
                        </details>
                      ) : t.statut !== 'cloturee' && t.statut !== 'annulee' ? (
                        <form action={annulerTache} style={{ display: 'inline' }}>
                          <input type="hidden" name="id" value={t.id} />
                          <button className="btn ghost" style={{ padding: '3px 8px', fontSize: 11, color: 'var(--danger)' }}>Annuler</button>
                        </form>
                      ) : ('—')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ============ Chaîne de rapports : mon équipe ============ */}
      {nommee && statsEquipe.length > 0 && (
        <section className="section">
          <header>
            <h2>Chaîne de rapports — mon équipe</h2>
            <span className="count">{statsEquipe.length} personne(s) supervisée(s)</span>
          </header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Personne</th><th>Rôle</th><th>Cabinet</th><th>Tâches ouvertes</th><th>Clôturées</th><th>Dernier rapport</th><th></th></tr>
              </thead>
              <tbody>
                {statsEquipe.map((u) => (
                  <tr key={u.id} style={personneDetail?.id === u.id ? { background: 'rgba(124,58,237,0.06)' } : undefined}>
                    <td><strong>{u.nom ?? u.email}</strong></td>
                    <td>{ROLE_LABELS[u.role as Role] ?? u.role}</td>
                    <td>{u.cabinet?.nom ?? '—'}</td>
                    <td>{u.aFaire > 0 ? <span className="badge warn">{u.aFaire}</span> : '0'}</td>
                    <td>{u.cloturees}</td>
                    <td>{fdate(u.derniereCloture)}</td>
                    <td>
                      <Link href={`${base}?personne=${u.id}`} className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }}>
                        Détails ▸
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ============ Détail d'un supervisé ============ */}
      {personneDetail && (
        <section className="section">
          <header>
            <h2>📄 Rapports de {personneDetail.nom ?? personneDetail.email}</h2>
            <Link href={base} className="badge neutral" style={{ textDecoration: 'none' }}>Fermer ✕</Link>
          </header>
          <div className="table-wrap">
            {tachesPersonne.length === 0 ? (
              <div className="empty">Aucune tâche pour cette personne.</div>
            ) : (
              <table>
                <thead>
                  <tr><th>Tâche</th><th>De</th><th>Cabinet</th><th>Échéance</th><th>Statut</th><th>Compte-rendu</th></tr>
                </thead>
                <tbody>
                  {tachesPersonne.map((t) => (
                    <tr key={t.id}>
                      <td className="wrap" style={{ whiteSpace: 'normal', minWidth: 160 }}>
                        <strong>{t.titre}</strong>
                        {t.description && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.description}</div>}
                      </td>
                      <td>{t.creePar?.nom ?? (t.type === 'auto' ? 'Système' : '—')}</td>
                      <td>{t.cabinet?.nom ?? '—'}</td>
                      <td>{fdate(t.echeance)}</td>
                      <td>{badgeStatut(t.statut)}</td>
                      <td className="wrap" style={{ whiteSpace: 'normal', maxWidth: 320 }}>
                        {t.compteRendu ? (
                          <>
                            <span style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{t.compteRendu}</span>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Clôturée le {fdate(t.clotureeLe)}</div>
                          </>
                        ) : ('—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </>
  );
}
