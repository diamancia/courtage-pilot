import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { getOptions } from '@/lib/options';
import {
  calculerPerformance,
  FILIERES,
  FILIERE_KEYS,
  FILIERE_LABEL,
  PRODUIT_LABEL,
} from '@/lib/performance';
import { perimetreDe } from '@/lib/perimetre';
import { Histogram, Donut, LineChart, Gauge, topNplusAutres } from '@/components/Charts';

export const dynamic = 'force-dynamic';

const MOIS_COURT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const MEDAILLE = ['🥇', '🥈', '🥉'];
const dh = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} DH`;
const prenom = (nom: string) => nom.split(' ')[0];

type Vue = 'filiere' | 'produit' | 'evolution' | 'tro';
const VUES: { key: Vue; label: string }[] = [
  { key: 'filiere', label: 'Par filière' },
  { key: 'produit', label: 'Par produit' },
  { key: 'evolution', label: 'Évolution' },
  { key: 'tro', label: 'TRO (objectifs)' },
];

export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; f?: string | string[]; camp?: string; applied?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!can(session.role, 'tousCabinets')) redirect('/direction/flux');

  const params = await searchParams;
  const vue: Vue = (VUES.some((v) => v.key === params.vue) ? params.vue : 'filiere') as Vue;
  const applied = params.applied === '1';
  const fArr = (Array.isArray(params.f) ? params.f : params.f ? [params.f] : []).filter((f) => FILIERE_KEYS.includes(f));
  const filieres = applied ? fArr : FILIERE_KEYS; // par défaut : toutes incluses
  const camp = typeof params.camp === 'string' && params.camp ? params.camp : undefined;

  const campagnes = await getOptions(session.tenantId, 'campagne');
  const campLabel = (code?: string) => (code ? (campagnes.find((c) => c.valeur === code)?.label ?? code) : null);

  const perimetre = await perimetreDe(session);
  const lignes = await calculerPerformance(session.tenantId, { filieres, campagne: camp, perimetre });
  const tri = [...lignes].sort((a, b) =>
    vue === 'tro' ? (b.troPct ?? -1) - (a.troPct ?? -1) : b.prime - a.prime,
  );
  const top3 = tri.slice(0, 3);
  const now = new Date();

  // Conserve les réglages en changeant de vue (liens du sélecteur).
  const buildQS = (v: Vue) => {
    const sp = new URLSearchParams();
    sp.set('vue', v);
    if (applied) {
      sp.set('applied', '1');
      for (const f of filieres) sp.append('f', f);
    }
    if (camp) sp.set('camp', camp);
    return `?${sp.toString()}`;
  };

  // Répartition réseau par produit (vue produit).
  const parProduitReseau = new Map<string, number>();
  for (const l of lignes) for (const [prod, v] of Object.entries(l.parProduit)) {
    parProduitReseau.set(prod, (parProduitReseau.get(prod) ?? 0) + v);
  }
  const donutProduits = topNplusAutres(
    [...parProduitReseau.entries()].map(([code, value]) => ({ label: PRODUIT_LABEL[code] ?? code, value: Math.round(value) })),
    4,
  );

  const histoTop = tri.slice(0, 8).map((l) => ({ label: prenom(l.nom), value: Math.round(l.prime) }));

  return (
    <>
      <div className="page-head">
        <h1>Top cabinets — performance par filière</h1>
        <p>Classement des cabinets sur les filières que vous jugez prioritaires. Choisissez les filières à inclure et l’angle d’analyse.</p>
      </div>

      {/* --- Sélecteur de vue --- */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {VUES.map((v) => (
          <Link
            key={v.key}
            href={buildQS(v.key)}
            className={`badge ${v.key === vue ? 'ok' : 'neutral'}`}
            style={{ textDecoration: 'none', padding: '6px 12px' }}
          >
            {v.label}
          </Link>
        ))}
      </div>

      {/* --- Réglages : filières incluses + campagne --- */}
      <section className="section">
        <header>
          <h2>Filières prioritaires</h2>
          <span className="count">{filieres.length}/{FILIERE_KEYS.length} incluses{camp ? ` · ${campLabel(camp)}` : ''}</span>
        </header>
        <form method="get" style={{ padding: 16, display: 'grid', gap: 14 }}>
          <input type="hidden" name="vue" value={vue} />
          <input type="hidden" name="applied" value="1" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {FILIERES.map((f) => (
              <label key={f.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" name="f" value={f.key} defaultChecked={filieres.includes(f.key)} style={{ width: 'auto' }} />
                {f.label}
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ margin: 0, minWidth: 220 }}>
              <span className="lbl">Campagne (optionnel)</span>
              <select name="camp" defaultValue={camp ?? ''}>
                <option value="">Toutes campagnes</option>
                {campagnes.map((c) => <option key={c.valeur} value={c.valeur}>{c.label}</option>)}
              </select>
            </label>
            <button type="submit" className="btn">Appliquer</button>
            <Link href={`?vue=${vue}`} className="btn ghost">Tout inclure</Link>
          </div>
        </form>
      </section>

      {/* --- Podium top 3 --- */}
      <div className="podium-grid">
        {top3.map((l, i) => (
          <div key={l.cabinetId} className={`podium p${i + 1}`}>
            <span className="podium-medal">{MEDAILLE[i]}</span>
            <span className="podium-nom">{l.nom}</span>
            <span className="podium-val">
              {vue === 'tro' ? `${l.troPct ?? 0} %` : dh(l.prime)}
            </span>
            <span className="podium-sub">
              {vue === 'tro' ? `${l.troReal} / ${l.troObj} affaires` : `${l.nb} affaire(s)`}
            </span>
          </div>
        ))}
        {top3.length === 0 && <p className="lg-empty" style={{ padding: 24 }}>Aucune donnée sur ce périmètre.</p>}
      </div>

      {/* --- Contenu selon la vue --- */}
      {vue === 'evolution' ? (
        <div className="chart-grid">
          {top3.map((l) => (
            <section key={l.cabinetId} className="section" style={{ marginBottom: 0 }}>
              <header><h2>📈 {l.nom}</h2><span className="count">{dh(l.prime)}</span></header>
              <LineChart unit="DH" data={l.parMois.slice(0, now.getMonth() + 1).map((v, m) => ({ label: MOIS_COURT[m], value: Math.round(v) }))} />
            </section>
          ))}
        </div>
      ) : vue === 'tro' ? (
        <div className="chart-grid">
          {top3.map((l) => (
            <section key={l.cabinetId} className="section" style={{ marginBottom: 0 }}>
              <header><h2>🎯 {l.nom}</h2></header>
              {l.troObj > 0 ? (
                <Gauge value={l.troReal} max={l.troObj} unit="aff." caption={`${l.troReal} affaires réalisées / objectif ${l.troObj}`} />
              ) : (
                <p className="lg-empty" style={{ padding: 24 }}>Pas d’objectif sur les filières incluses.</p>
              )}
            </section>
          ))}
        </div>
      ) : vue === 'produit' ? (
        <div className="chart-grid">
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>Top cabinets (CA)</h2></header>
            <Histogram unit="DH" data={histoTop} />
          </section>
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>🥧 CA réseau par produit</h2></header>
            <Donut unit="DH" data={donutProduits} />
          </section>
        </div>
      ) : (
        <section className="section">
          <header><h2>Classement (CA sur filières incluses)</h2></header>
          <Histogram unit="DH" data={histoTop} />
        </section>
      )}

      {/* --- Tableau détaillé --- */}
      <section className="section">
        <header>
          <h2>Détail par cabinet</h2>
          <span className="count">{tri.length} cabinets</span>
        </header>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Cabinet</th>
                {vue === 'tro' ? (
                  <>
                    <th>TRO</th>
                    <th>Réalisé / objectif</th>
                  </>
                ) : (
                  <>
                    <th>CA réalisé</th>
                    <th>Affaires</th>
                    {filieres.map((f) => <th key={f}>{FILIERE_LABEL[f]}</th>)}
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {tri.map((l, i) => (
                <tr key={l.cabinetId}>
                  <td>{i + 1}</td>
                  <td>{l.nom}</td>
                  {vue === 'tro' ? (
                    <>
                      <td><strong>{l.troPct != null ? `${l.troPct} %` : '—'}</strong></td>
                      <td>{l.troObj > 0 ? `${l.troReal} / ${l.troObj}` : '—'}</td>
                    </>
                  ) : (
                    <>
                      <td><span className="money">{dh(l.prime)}</span></td>
                      <td>{l.nb}</td>
                      {filieres.map((f) => <td key={f}>{l.parBranche[f] ? dh(l.parBranche[f]) : '—'}</td>)}
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
