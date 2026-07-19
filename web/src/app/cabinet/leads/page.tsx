import Link from 'next/link';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { aDroit } from '@/lib/droits';
import { getOptions, LISTE } from '@/lib/options';
import { BRANCHES, LEAD_STATUT_OPTIONS, TYPE_CLIENT_OPTIONS, RELANCE_CANAUX } from '@/lib/products';
import { creerLead, changerStatutLead, ajouterRelance, ajouterOptionSource } from './actions';

export const dynamic = 'force-dynamic';

const STATUT_LABEL: Record<string, string> = Object.fromEntries(LEAD_STATUT_OPTIONS.map((s) => [s.code, s.label]));

function statutBadge(statut: string) {
  const cls: Record<string, string> = {
    dans_le_pipe: 'neutral',
    en_negociation: 'warn',
    realise: 'ok',
    perdu: 'danger',
  };
  return <span className={`badge ${cls[statut] ?? 'neutral'}`}>{STATUT_LABEL[statut] ?? statut}</span>;
}

function dh(n: number | null | undefined) {
  return n ? `${n.toLocaleString('fr-FR')} DH` : '—';
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; source?: string }>;
}) {
  const session = (await getSession())!;
  const { ok, error, source: filtreSource } = await searchParams;

  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Leads / Prospects</h1>
        <p>Connectez-vous avec un rôle rattaché à un cabinet pour gérer les leads.</p>
      </div>
    );
  }

  // Liste « Source » configurable + libellés + filtre courant.
  const sources = await getOptions(session.tenantId, LISTE.sourceLead);
  const sourceLabel = (code: string | null) =>
    code ? (sources.find((s) => s.valeur === code)?.label ?? code) : '—';
  const peutGererListes = await aDroit(session, 'gererListes');

  const leads = await prisma.lead.findMany({
    where: {
      tenantId: session.tenantId,
      cabinetId: session.cabinetId,
      ...(filtreSource ? { source: filtreSource } : {}),
    },
    orderBy: { updatedAt: 'desc' },
    take: 100,
    include: { _count: { select: { relances: true } } },
  });

  const k = {
    total: leads.length,
    pipe: leads.filter((l) => l.statut === 'dans_le_pipe').length,
    nego: leads.filter((l) => l.statut === 'en_negociation').length,
    realise: leads.filter((l) => l.statut === 'realise').length,
    perdu: leads.filter((l) => l.statut === 'perdu').length,
  };

  const flash: Record<string, string> = {
    cree: 'Lead créé.',
    statut: 'Statut mis à jour.',
    relance: 'Relance enregistrée.',
    source_ajoutee: 'Nouvelle source ajoutée à la liste.',
  };

  return (
    <>
      <div className="page-head">
        <h1>Leads / Prospects — {session.cabinetNom}</h1>
        <p>Pipeline commercial : de la prospection à la signature.</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {flash[ok] ?? 'Fait.'}</p>}
      {error === 'nom' && <p className="badge danger" style={{ marginBottom: 16 }}>Le nom est requis.</p>}
      {error === 'droit' && <p className="badge danger" style={{ marginBottom: 16 }}>Vous n’avez pas le droit d’ajouter une source (réservé à l’administrateur).</p>}
      {error === 'source_vide' && <p className="badge danger" style={{ marginBottom: 16 }}>Saisissez un nom de source.</p>}

      <div className="kpi-grid">
        <div className="kpi"><div className="label">Total</div><div className="value">{k.total}</div></div>
        <div className="kpi"><div className="label">Dans le pipe</div><div className="value">{k.pipe}</div></div>
        <div className="kpi"><div className="label">En négociation</div><div className="value">{k.nego}</div></div>
        <div className="kpi"><div className="label">Réalisés</div><div className="value">{k.realise}</div></div>
        <div className="kpi"><div className="label">Perdus</div><div className="value">{k.perdu}</div></div>
      </div>

      <section className="section">
        <header><h2>Nouveau lead</h2></header>
        <form action={creerLead} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Nom / raison sociale *</span>
            <input name="nom" required placeholder="Ex: Ste Alami" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Contact</span>
            <input name="contact" placeholder="Personne" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Téléphone</span>
            <input name="telephone" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Produit visé</span>
            <select name="produitVise" defaultValue="">
              <option value="">—</option>
              {BRANCHES.map((b) => (
                <optgroup key={b.key} label={b.label}>
                  {b.produits.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Montant potentiel (DH)</span>
            <input name="montantPotentiel" inputMode="decimal" placeholder="Ex: 8000" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Type</span>
            <select name="typeClient" defaultValue="nouveau">
              {TYPE_CLIENT_OPTIONS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Source</span>
            <select name="source" defaultValue={filtreSource ?? ''}>
              <option value="">—</option>
              {sources.map((s) => <option key={s.valeur} value={s.valeur}>{s.label}</option>)}
            </select>
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="btn block">Ajouter</button>
          </div>
        </form>
      </section>

      {/* --- Filtre par source + ajout d'une nouvelle source (admin/délégué) --- */}
      <section className="section">
        <header>
          <h2>Filtrer par source</h2>
          {filtreSource && <span className="count">1 filtre actif</span>}
        </header>
        <div style={{ padding: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link href="/cabinet/leads" className={`badge ${!filtreSource ? 'ok' : 'neutral'}`} style={{ textDecoration: 'none' }}>
            Toutes
          </Link>
          {sources.map((s) => (
            <Link
              key={s.valeur}
              href={`/cabinet/leads?source=${encodeURIComponent(s.valeur)}`}
              className={`badge ${filtreSource === s.valeur ? 'ok' : 'neutral'}`}
              style={{ textDecoration: 'none' }}
            >
              {s.label}
            </Link>
          ))}
        </div>
        {peutGererListes ? (
          <form action={ajouterOptionSource} style={{ padding: '0 16px 16px', display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ margin: 0, minWidth: 220 }}>
              <span className="lbl">Ajouter une source à la liste</span>
              <input name="nouvelleSource" placeholder="Ex: Salon professionnel" />
            </label>
            <button type="submit" className="btn ghost">+ Ajouter</button>
          </form>
        ) : (
          <p style={{ padding: '0 16px 16px', margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            Pour ajouter une source à la liste, il faut la capacité « gérer les listes » (administrateur, ou droit délégué).
          </p>
        )}
      </section>

      <section className="section">
        <header><h2>Pipeline</h2><span className="count">{leads.length}</span></header>
        <div className="table-wrap">
          {leads.length === 0 ? (
            <div className="empty">Aucun lead. Créez-en un ci-dessus.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Nom</th><th>Produit</th><th>Source</th><th>Montant</th><th>Type</th>
                  <th>Relances</th><th>Statut</th><th>Faire avancer</th><th>Relancer</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td>{l.nom}{l.contact ? <div className="mono" style={{ fontSize: 11 }}>{l.contact}</div> : null}</td>
                    <td>{l.produitVise ?? '—'}</td>
                    <td>{sourceLabel(l.source)}</td>
                    <td>{dh(l.montantPotentiel)}</td>
                    <td>{l.typeClient === 'existant' ? 'Existant' : 'Nouveau'}</td>
                    <td>{l._count.relances}</td>
                    <td>{statutBadge(l.statut)}</td>
                    <td>
                      <form action={changerStatutLead} style={{ display: 'flex', gap: 4 }}>
                        <input type="hidden" name="id" value={l.id} />
                        <select name="statut" defaultValue={l.statut} style={{ padding: '4px 6px', width: 'auto' }}>
                          {LEAD_STATUT_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
                        </select>
                        <button className="btn ghost" style={{ padding: '4px 8px' }}>OK</button>
                      </form>
                    </td>
                    <td>
                      <form action={ajouterRelance} style={{ display: 'flex', gap: 4 }}>
                        <input type="hidden" name="id" value={l.id} />
                        <select name="canal" defaultValue="appel" style={{ padding: '4px 6px', width: 'auto' }}>
                          {RELANCE_CANAUX.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                        </select>
                        <button className="btn ghost" style={{ padding: '4px 8px' }}>+</button>
                      </form>
                    </td>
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
