import Link from 'next/link';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { getOptions, LISTE } from '@/lib/options';
import { BRANCHES } from '@/lib/products';
import { calculerCommission, tauxApport, partApporteur, PART_DEFAUT } from '@/lib/commissions';
import { Donut, Histogram } from '@/components/Charts';
import { creerAffaireApportee, supprimerAffaireApportee } from './actions';

export const dynamic = 'force-dynamic';

const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);
const STATUT_OPTIONS = [
  { code: 'gagnee', label: 'Gagnée' },
  { code: 'en_cours', label: 'En cours' },
  { code: 'perdue', label: 'Perdue' },
];

function dh(n: number | null | undefined) {
  return n ? `${n.toLocaleString('fr-FR')} DH` : '—';
}

export default async function AffairesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; t?: string | string[]; camp?: string }>;
}) {
  const session = (await getSession())!;
  const { ok, error, t, camp } = await searchParams;

  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Mes affaires & commissions</h1>
        <p>Connectez-vous avec un rôle rattaché à un cabinet pour enregistrer vos affaires.</p>
      </div>
    );
  }

  // Campagnes configurables + filtres courants.
  const campagnes = await getOptions(session.tenantId, 'campagne');
  const campLabel = (code: string | null) =>
    code ? (campagnes.find((c) => c.valeur === code)?.label ?? code) : '—';
  const typesSel = Array.isArray(t) ? t : t ? [t] : [];

  // Part de commission de la personne connectée (fixée par le directeur, sinon défaut).
  const me = session.userId
    ? await prisma.user.findUnique({ where: { id: session.userId }, select: { partApporteur: true } })
    : null;
  const maPart = me?.partApporteur ?? null;

  const affaires = await prisma.affaire.findMany({
    where: {
      tenantId: session.tenantId,
      cabinetId: session.cabinetId,
      type: 'apport',
      ...(session.userId ? { apporteurId: session.userId } : {}),
      ...(typesSel.length ? { sousType: { in: typesSel } } : {}),
      ...(camp ? { campagne: camp } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  const totalPrime = affaires.reduce((s, a) => s + (a.prime ?? 0), 0);
  const totalCommission = affaires.reduce((s, a) => s + calculerCommission(a.sousType, a.prime, maPart), 0);
  const partPct = Math.round(partApporteur(maPart) * 100);

  // Regroupements pour les graphiques (commission par type de produit / par campagne).
  const cumul = (cle: (a: (typeof affaires)[number]) => string) => {
    const m = new Map<string, number>();
    for (const a of affaires) m.set(cle(a), (m.get(cle(a)) ?? 0) + calculerCommission(a.sousType, a.prime, maPart));
    return [...m.entries()].map(([label, value]) => ({ label, value: Math.round(value) }));
  };
  const parProduit = cumul((a) => (a.sousType ? (PRODUIT_LABEL[a.sousType] ?? a.sousType) : '—'));
  const parCampagne = cumul((a) => campLabel(a.campagne));

  const flash: Record<string, string> = {
    cree: 'Affaire enregistrée.',
    supprime: 'Affaire supprimée.',
  };

  return (
    <>
      <div className="page-head">
        <h1>Mes affaires & commissions{session.userNom ? ` — ${session.userNom}` : ''}</h1>
        <p>Enregistrez les affaires que vous avez apportées. La commission est calculée automatiquement (taux du produit × prime).</p>
      </div>

      {ok && <p className="badge ok" style={{ marginBottom: 16 }}>✓ {flash[ok] ?? 'Fait.'}</p>}
      {error === 'produit' && <p className="badge danger" style={{ marginBottom: 16 }}>Choisissez un type d’affaire.</p>}
      <p className="badge neutral" style={{ marginBottom: 16 }}>
        Votre part de commission d’apport : <strong>&nbsp;{partPct} %</strong>&nbsp; de la commission compagnie
        {maPart == null ? ' (valeur par défaut)' : ' (fixée par la direction)'}.
      </p>
      {!session.userId && (
        <p className="badge warn" style={{ marginBottom: 16 }}>
          Vous êtes connecté par rôle (sans nom) : vos affaires ne vous seront pas attribuées personnellement.
          Connectez-vous avec <strong>votre nom</strong> pour un suivi individuel.
        </p>
      )}

      <div className="kpi-grid">
        <div className="kpi"><div className="label">Affaires</div><div className="value">{affaires.length}</div></div>
        <div className="kpi"><div className="label">Prime totale</div><div className="value">{dh(totalPrime)}</div></div>
        <div className="kpi"><div className="label">Commission totale</div><div className="value">{dh(Math.round(totalCommission))}</div></div>
      </div>

      {affaires.length > 0 && (
        <div className="chart-grid" style={{ marginBottom: 24 }}>
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>Commission par type d’affaire</h2></header>
            <Donut unit="DH" data={parProduit} />
          </section>
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>Commission par campagne</h2></header>
            <Histogram unit="DH" data={parCampagne} />
          </section>
        </div>
      )}

      {/* --- Enregistrer une affaire apportée --- */}
      <section className="section">
        <header><h2>Enregistrer une affaire</h2></header>
        <form action={creerAffaireApportee} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'flex-end' }}>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Type d’affaire *</span>
            <select name="produit" required defaultValue="">
              <option value="" disabled>—</option>
              {BRANCHES.map((b) => (
                <optgroup key={b.key} label={b.label}>
                  {b.produits.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Prime nette (DH)</span>
            <input name="prime" inputMode="decimal" placeholder="Ex: 12000" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Campagne</span>
            <select name="campagne" defaultValue="">
              <option value="">—</option>
              {campagnes.map((c) => <option key={c.valeur} value={c.valeur}>{c.label}</option>)}
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Statut</span>
            <select name="statut" defaultValue="gagnee">
              {STATUT_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
            </select>
          </label>
          <button type="submit" className="btn">Enregistrer</button>
        </form>
      </section>

      {/* --- Filtres : type d'affaire (cases à cocher) + campagne --- */}
      <section className="section">
        <header>
          <h2>Filtrer</h2>
          {(typesSel.length > 0 || camp) && <Link href="/cabinet/affaires" className="badge neutral" style={{ textDecoration: 'none' }}>Réinitialiser</Link>}
        </header>
        <form method="get" style={{ padding: 16, display: 'grid', gap: 12 }}>
          <div>
            <span className="lbl" style={{ display: 'block', marginBottom: 8 }}>Types d’affaire</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {BRANCHES.flatMap((b) => b.produits).map((p) => (
                <label key={p.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <input type="checkbox" name="t" value={p.code} defaultChecked={typesSel.includes(p.code)} />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ margin: 0, minWidth: 200 }}>
              <span className="lbl">Campagne</span>
              <select name="camp" defaultValue={camp ?? ''}>
                <option value="">Toutes</option>
                {campagnes.map((c) => <option key={c.valeur} value={c.valeur}>{c.label}</option>)}
              </select>
            </label>
            <button type="submit" className="btn ghost">Appliquer les filtres</button>
          </div>
        </form>
      </section>

      {/* --- Liste des affaires + commissions --- */}
      <section className="section">
        <header><h2>Détail</h2><span className="count">{affaires.length}</span></header>
        <div className="table-wrap">
          {affaires.length === 0 ? (
            <div className="empty">Aucune affaire. Enregistrez-en une ci-dessus.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Type d’affaire</th><th>Campagne</th><th>Prime</th>
                  <th>Taux</th><th>Commission</th><th>Statut</th><th></th>
                </tr>
              </thead>
              <tbody>
                {affaires.map((a) => (
                  <tr key={a.id}>
                    <td>{a.createdAt.toLocaleDateString('fr-FR')}</td>
                    <td>{a.sousType ? (PRODUIT_LABEL[a.sousType] ?? a.sousType) : '—'}</td>
                    <td>{campLabel(a.campagne)}</td>
                    <td>{dh(a.prime)}</td>
                    <td>{(tauxApport(a.sousType, maPart) * 100).toFixed(1)} %</td>
                    <td><strong>{dh(Math.round(calculerCommission(a.sousType, a.prime, maPart)))}</strong></td>
                    <td>{STATUT_OPTIONS.find((s) => s.code === a.statut)?.label ?? a.statut}</td>
                    <td>
                      <form action={supprimerAffaireApportee}>
                        <input type="hidden" name="id" value={a.id} />
                        <button className="btn ghost" style={{ padding: '2px 8px', fontSize: 11, color: 'var(--danger)' }}>suppr.</button>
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
