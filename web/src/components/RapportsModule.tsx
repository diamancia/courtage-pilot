import { prisma } from '@/lib/prisma';
import type { Session } from '@/lib/session';
import { ROLE_LABELS, type Role } from '@/lib/roles';
import { ACTIONS_CORRECTIVES } from '@/lib/actions-correctives';
import {
  superieurDirect,
  periodeCourante,
  MORAL_LABEL,
  TYPE_RAPPORT_LABEL,
  STATUT_RAPPORT_BADGE,
} from '@/lib/rapports';
import { envoyerRapport, repondreRapport, marquerLu } from '@/app/rapports/actions';

// Module « Rapports d'activité » (partagé cabinet / réseau).
// Inspiré des remontées d'activité d'un CRM réseau : chaque personne envoie un
// rapport périodique à son supérieur direct (chiffres figés + difficultés, actions,
// besoins, moral) ; le supérieur lit et répond dans un fil façon mail.

const FLASH: Record<string, string> = {
  envoye: 'Rapport envoyé à votre supérieur.',
  repondu: 'Réponse enregistrée.',
  lu: 'Rapport marqué comme lu.',
};
const ERREURS: Record<string, string> = {
  compte: 'Connectez-vous avec un compte nominatif (votre nom) pour utiliser les rapports.',
  pas_superieur: 'Aucun supérieur n’est configuré au-dessus de vous : aucun destinataire pour le rapport.',
  corps: 'Votre réponse ne peut pas être vide.',
  droit: 'Action non autorisée sur ce rapport.',
};

function fdate(d: Date | null) {
  return d ? d.toLocaleDateString('fr-FR') : '—';
}
function fdatetime(d: Date) {
  return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
function dh(n: number) {
  return `${Math.round(n).toLocaleString('fr-FR')} DH`;
}

function badgeStatut(statut: string) {
  const b = STATUT_RAPPORT_BADGE[statut] ?? STATUT_RAPPORT_BADGE.envoye;
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

// Encart chiffres + contenu d'un rapport (réutilisé côté auteur et destinataire).
function CorpsRapport({ r }: { r: RapportComplet }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="kpi-grid kpi-grid--3">
        <div className="kpi"><div className="label">💰 CA réalisé</div><div className="value">{dh(r.caRealise)}</div></div>
        <div className="kpi"><div className="label">📄 Affaires</div><div className="value">{r.nbAffaires}</div></div>
        <div className="kpi"><div className="label">🎯 Leads</div><div className="value">{r.nbLeads}</div></div>
      </div>
      {r.moral && (
        <p style={{ margin: 0, fontSize: 13 }}>
          <strong>Moral / ressenti :</strong> {MORAL_LABEL[r.moral] ?? r.moral}
        </p>
      )}
      {r.difficultes && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Difficultés rencontrées</div>
          <p style={{ margin: '2px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{r.difficultes}</p>
        </div>
      )}
      {(r.actions.length > 0 || r.actionsTexte) && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Actions menées</div>
          {r.actions.length > 0 && (
            <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13 }}>
              {r.actions.map((a) => <li key={a}>{ACTIONS_CORRECTIVES[a]?.label ?? a}</li>)}
            </ul>
          )}
          {r.actionsTexte && <p style={{ margin: '2px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{r.actionsTexte}</p>}
        </div>
      )}
      {r.besoins && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Besoins / demandes au supérieur</div>
          <p style={{ margin: '2px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{r.besoins}</p>
        </div>
      )}
    </div>
  );
}

// Fil de discussion (messages) + zone de réponse.
function FilDiscussion({ r, moi, ouvert }: { r: RapportComplet; moi: string; ouvert: boolean }) {
  return (
    <details open={ouvert} style={{ marginTop: 10 }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--brand)', fontWeight: 600 }}>
        💬 Échanges ({r.messages.length}){!ouvert ? ' — ouvrir / répondre' : ''}
      </summary>
      <div style={{ display: 'grid', gap: 8, padding: '10px 0' }}>
        {r.messages.length === 0 && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>Aucune remarque pour l’instant.</p>
        )}
        {r.messages.map((m) => {
          const deMoi = m.auteurId === moi;
          return (
            <div
              key={m.id}
              style={{
                justifySelf: deMoi ? 'end' : 'start',
                maxWidth: '85%',
                background: deMoi ? 'rgba(124,58,237,0.10)' : 'var(--surface-2, rgba(0,0,0,0.04))',
                borderRadius: 10,
                padding: '8px 12px',
              }}
            >
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>
                {deMoi ? 'Vous' : m.auteur.nom ?? m.auteur.email} · {fdatetime(m.createdAt)}
              </div>
              <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{m.corps}</div>
            </div>
          );
        })}
        <form action={repondreRapport} style={{ display: 'grid', gap: 6, marginTop: 4 }}>
          <input type="hidden" name="rapportId" value={r.id} />
          <textarea name="corps" required rows={2} placeholder="Écrire une remarque / réponse…" />
          <div><button className="btn" style={{ padding: '6px 14px', fontSize: 13 }}>Envoyer la réponse</button></div>
        </form>
      </div>
    </details>
  );
}

type RapportComplet = Awaited<ReturnType<typeof chargerRapports>>['recus'][number];

async function chargerRapports(tenantId: string, userId: string) {
  const include = {
    auteur: { select: { nom: true, email: true, role: true, cabinet: { select: { nom: true } } } },
    destinataire: { select: { nom: true, email: true } },
    cabinet: { select: { nom: true } },
    messages: {
      orderBy: { createdAt: 'asc' as const },
      include: { auteur: { select: { nom: true, email: true } } },
    },
  };
  const [recus, envoyes] = await Promise.all([
    prisma.rapport.findMany({
      where: { tenantId, destinataireId: userId },
      orderBy: { envoyeLe: 'desc' },
      take: 100,
      include,
    }),
    prisma.rapport.findMany({
      where: { tenantId, auteurId: userId },
      orderBy: { envoyeLe: 'desc' },
      take: 100,
      include,
    }),
  ]);
  return { recus, envoyes };
}

export async function RapportsModule({
  session,
  ok,
  error,
  ouvrir,
}: {
  session: Session;
  ok?: string;
  error?: string;
  ouvrir?: string;
}) {
  const nommee = Boolean(session.userId);

  // Qui est mon supérieur (destinataire de mon prochain rapport) + aperçu de la période.
  const auteur = nommee
    ? await prisma.user.findUnique({
        where: { id: session.userId! },
        select: { id: true, tenantId: true, role: true, cabinetId: true },
      })
    : null;
  const sup = auteur ? await superieurDirect(auteur) : null;
  const apercuMois = periodeCourante('mensuel');
  const apercuHebdo = periodeCourante('hebdo');

  const { recus, envoyes } = nommee
    ? await chargerRapports(session.tenantId, session.userId!)
    : { recus: [], envoyes: [] };

  const nonLus = recus.filter((r) => r.statut === 'envoye').length;

  return (
    <>
      <div className="page-head">
        <h1>Rapports d’activité</h1>
        <p>Envoyez votre rapport périodique à votre supérieur, et lisez ceux de votre équipe — avec réponses façon messagerie.</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {FLASH[ok] ?? 'Fait.'}</p>}
      {error && <p className="badge danger" style={{ marginBottom: 16 }}>{ERREURS[error] ?? 'Erreur.'}</p>}
      {!nommee && (
        <p className="badge warn" style={{ marginBottom: 16 }}>
          Vous êtes connecté sans compte nominatif : les rapports nécessitent un compte à votre nom
          (demandez-le à l’administrateur).
        </p>
      )}

      {nommee && (
        <div className="kpi-grid kpi-grid--3" style={{ marginBottom: 20 }}>
          <div className="kpi"><div className="label">📥 Reçus</div><div className="value">{recus.length}</div></div>
          <div className={`kpi${nonLus > 0 ? ' alert' : ''}`}><div className="label">🔴 Non lus</div><div className="value">{nonLus}</div></div>
          <div className="kpi"><div className="label">📤 Envoyés</div><div className="value">{envoyes.length}</div></div>
        </div>
      )}

      {/* ============ Rédiger un rapport ============ */}
      {nommee && (
        <section className="section">
          <header>
            <h2>Rédiger mon rapport</h2>
            <span className="count">
              {sup ? `à : ${sup.nom ?? sup.email} (${ROLE_LABELS[sup.role as Role] ?? sup.role})` : 'aucun supérieur configuré'}
            </span>
          </header>
          {!sup ? (
            <div className="empty">
              Aucun supérieur n’est défini au-dessus de votre rôle : impossible d’adresser un rapport pour le moment.
            </div>
          ) : (
            <form action={envoyerRapport} style={{ padding: 16, display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Période</span>
                  <select name="type" defaultValue="mensuel">
                    <option value="mensuel">{TYPE_RAPPORT_LABEL.mensuel} — {apercuMois.label}</option>
                    <option value="hebdo">{TYPE_RAPPORT_LABEL.hebdo} — {apercuHebdo.label}</option>
                  </select>
                </label>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', maxWidth: 380 }}>
                  💡 Les chiffres (CA, affaires, leads) de la période sont calculés et figés
                  automatiquement au moment de l’envoi — vous n’avez pas à les saisir.
                </p>
              </div>

              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">Moral / ressenti de la période</span>
                <select name="moral" defaultValue="">
                  <option value="">—</option>
                  {Object.entries(MORAL_LABEL).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>

              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">Difficultés rencontrées</span>
                <textarea name="difficultes" rows={2} placeholder="Ce qui a bloqué / ralenti (clients, produits, concurrence, organisation…)" />
              </label>

              <div className="field" style={{ margin: 0 }}>
                <span className="lbl">Actions menées</span>
                <div style={{ display: 'grid', gap: 4, marginTop: 4 }}>
                  {Object.entries(ACTIONS_CORRECTIVES).map(([code, a]) => (
                    <label key={code} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                      <input type="checkbox" name="actions" value={code} style={{ width: 'auto' }} />
                      {a.label}
                    </label>
                  ))}
                </div>
                <textarea name="actionsTexte" rows={2} placeholder="Autres actions / précisions…" style={{ marginTop: 6 }} />
              </div>

              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">Besoins / demandes à votre supérieur</span>
                <textarea name="besoins" rows={2} placeholder="Formation, renfort, matériel, arbitrage, validation…" />
              </label>

              <div><button type="submit" className="btn">Envoyer le rapport</button></div>
            </form>
          )}
        </section>
      )}

      {/* ============ Rapports reçus (de mon équipe) ============ */}
      {nommee && (
        <section className="section">
          <header><h2>📥 Rapports reçus</h2><span className="count">{recus.length}</span></header>
          {recus.length === 0 ? (
            <div className="empty">Aucun rapport reçu pour l’instant.</div>
          ) : (
            <div style={{ display: 'grid', gap: 14, padding: 16 }}>
              {recus.map((r) => (
                <article key={r.id} className="section" style={{ margin: 0 }}>
                  <header>
                    <h2 style={{ fontSize: 15 }}>
                      {r.auteur.nom ?? r.auteur.email}
                      <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                        {' '}· {ROLE_LABELS[r.auteur.role as Role] ?? r.auteur.role}
                        {r.auteur.cabinet ? ` · ${r.auteur.cabinet.nom}` : ''}
                      </span>
                    </h2>
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="badge neutral">{r.periodeLabel}</span>
                      {badgeStatut(r.statut)}
                    </span>
                  </header>
                  <div style={{ padding: 16 }}>
                    <CorpsRapport r={r} />
                    {r.statut === 'envoye' && (
                      <form action={marquerLu} style={{ marginTop: 10 }}>
                        <input type="hidden" name="rapportId" value={r.id} />
                        <button className="btn ghost" style={{ padding: '4px 12px', fontSize: 12 }}>Marquer comme lu</button>
                      </form>
                    )}
                    <FilDiscussion r={r} moi={session.userId!} ouvert={ouvrir === r.id} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ============ Mes rapports envoyés ============ */}
      {nommee && envoyes.length > 0 && (
        <section className="section">
          <header><h2>📤 Mes rapports envoyés</h2><span className="count">{envoyes.length}</span></header>
          <div style={{ display: 'grid', gap: 14, padding: 16 }}>
            {envoyes.map((r) => (
              <article key={r.id} className="section" style={{ margin: 0 }}>
                <header>
                  <h2 style={{ fontSize: 15 }}>
                    {r.periodeLabel}
                    <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                      {' '}· à {r.destinataire.nom ?? r.destinataire.email}
                    </span>
                  </h2>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Envoyé le {fdate(r.envoyeLe)}</span>
                    {badgeStatut(r.statut)}
                  </span>
                </header>
                <div style={{ padding: 16 }}>
                  <CorpsRapport r={r} />
                  <FilDiscussion r={r} moi={session.userId!} ouvert={ouvrir === r.id} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
