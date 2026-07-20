import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { BRANCHES } from '@/lib/products';
import { calculerCommission } from '@/lib/commissions';
import { indicateursCles } from '@/lib/indicateurs';
import { getOptions, LISTE } from '@/lib/options';
import { Donut, Histogram, LineChart, Gauge, topNplusAutres, type Datum } from '@/components/Charts';

export const dynamic = 'force-dynamic';

const MOIS_COURT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);
const STATUT_LABEL: Record<string, string> = {
  dans_le_pipe: 'Dans le pipe',
  en_negociation: 'En négociation',
  realise: 'Réalisé',
  perdu: 'Perdu',
};

// Indicateurs disponibles (cochables). `type` = types de graphe autorisés (1er = défaut).
type IndKey = 'commissions_mois' | 'top_produits' | 'ca_produit' | 'objectif' | 'pipeline' | 'leads_source';
const INDICATEURS: { key: IndKey; label: string; param: string; types: Array<'camembert' | 'barres' | 'courbe'> }[] = [
  { key: 'commissions_mois', label: 'Commissions par mois', param: 'tcomm', types: ['courbe', 'barres'] },
  { key: 'top_produits', label: 'Commissions par produit', param: 'tprod', types: ['camembert', 'barres'] },
  { key: 'ca_produit', label: 'CA (prime) par produit', param: 'tca', types: ['barres', 'camembert'] },
  { key: 'objectif', label: 'Taux d’atteinte objectif', param: 'tobj', types: [] },
  { key: 'pipeline', label: 'Pipeline par statut', param: 'tpipe', types: ['camembert', 'barres'] },
  { key: 'leads_source', label: 'Leads par source', param: 'tsrc', types: ['barres', 'camembert'] },
];
const DEFAUT: IndKey[] = ['commissions_mois', 'top_produits', 'objectif'];
const TYPE_LABEL = { camembert: '🥧 Camembert', barres: '📊 Barres', courbe: '📈 Courbe' } as const;

export default async function RapportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!session.cabinetId) {
    return (
      <div className="page-head">
        <h1>Graphiques & indicateurs</h1>
        <p>Connectez-vous avec un rôle rattaché à un cabinet pour voir vos graphiques.</p>
      </div>
    );
  }

  const params = await searchParams;
  const applique = params.appl === '1';
  const indParam = (Array.isArray(params.ind) ? params.ind : params.ind ? [params.ind] : []) as IndKey[];
  const visibles = applique ? indParam.filter((k) => INDICATEURS.some((i) => i.key === k)) : DEFAUT;

  // Reconstruit l'URL en changeant une clé (préserve le reste).
  const toSP = () => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
      else if (v != null) sp.set(k, String(v));
    }
    return sp;
  };
  const lien = (key: string, val: string) => {
    const sp = toSP();
    sp.set(key, val);
    return `?${sp.toString()}`;
  };
  const typeDe = (param: string, defaut: string) => {
    const v = params[param];
    return typeof v === 'string' ? v : defaut;
  };

  // --- Données (cabinet) ---
  const me = session.userId
    ? await prisma.user.findUnique({ where: { id: session.userId }, select: { partApporteur: true } })
    : null;
  const maPart = me?.partApporteur ?? null;
  const now = new Date();
  const debutAnnee = new Date(now.getFullYear(), 0, 1);

  const cabinet = await prisma.cabinet.findUnique({ where: { id: session.cabinetId }, select: { code: true } });
  const [affaires, leads, sources, ind] = await Promise.all([
    prisma.affaire.findMany({
      where: { tenantId: session.tenantId, cabinetId: session.cabinetId, type: 'apport', createdAt: { gte: debutAnnee } },
      select: { sousType: true, prime: true, createdAt: true },
    }),
    prisma.lead.findMany({
      where: { tenantId: session.tenantId, cabinetId: session.cabinetId },
      select: { statut: true, source: true },
    }),
    getOptions(session.tenantId, LISTE.sourceLead),
    indicateursCles(session.tenantId, { cabinetId: session.cabinetId, code: cabinet?.code }),
  ]);
  const sourceLabel = (code: string | null) => (code ? (sources.find((s) => s.valeur === code)?.label ?? code) : 'Non précisée');

  // Agrégats
  const commMois: Datum[] = MOIS_COURT.slice(0, now.getMonth() + 1).map((label) => ({ label, value: 0 }));
  const commProduit = new Map<string, number>();
  const caProduit = new Map<string, number>();
  for (const a of affaires) {
    const comm = calculerCommission(a.sousType, a.prime, maPart);
    commMois[a.createdAt.getMonth()].value += comm;
    const lbl = a.sousType ? (PRODUIT_LABEL[a.sousType] ?? a.sousType) : 'Autre';
    commProduit.set(lbl, (commProduit.get(lbl) ?? 0) + comm);
    caProduit.set(lbl, (caProduit.get(lbl) ?? 0) + (a.prime ?? 0));
  }
  const donneesComm = commMois.map((d) => ({ label: d.label, value: Math.round(d.value) }));
  const donneesTopProd = topNplusAutres([...commProduit.entries()].map(([label, value]) => ({ label, value: Math.round(value) })), 3);
  const donneesCaProd = [...caProduit.entries()].map(([label, value]) => ({ label, value: Math.round(value) })).sort((a, b) => b.value - a.value);

  const pipeMap = new Map<string, number>();
  const srcMap = new Map<string, number>();
  for (const l of leads) {
    pipeMap.set(l.statut, (pipeMap.get(l.statut) ?? 0) + 1);
    const s = sourceLabel(l.source);
    srcMap.set(s, (srcMap.get(s) ?? 0) + 1);
  }
  const donneesPipe: Datum[] = Object.keys(STATUT_LABEL).map((k) => ({ label: STATUT_LABEL[k], value: pipeMap.get(k) ?? 0 }));
  const donneesSrc = [...srcMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  // Rendu d'un graphe selon le type choisi
  const graphe = (type: string, data: Datum[], unit = ''): ReactNode => {
    if (type === 'courbe') return <LineChart unit={unit} data={data} />;
    if (type === 'barres') return <Histogram unit={unit} data={data} />;
    return <Donut unit={unit} data={data} />;
  };

  // En-tête d'une section avec le sélecteur de type de graphe
  const enTete = (titre: string, param: string, types: string[], actif: string): ReactNode => (
    <header>
      <h2>{titre}</h2>
      {types.length > 1 && (
        <span style={{ display: 'flex', gap: 6 }}>
          {types.map((t) => (
            <Link
              key={t}
              href={lien(param, t)}
              className={`badge ${t === actif ? 'ok' : 'neutral'}`}
              style={{ textDecoration: 'none' }}
            >
              {TYPE_LABEL[t as keyof typeof TYPE_LABEL]}
            </Link>
          ))}
        </span>
      )}
    </header>
  );

  const donneesDe: Record<IndKey, { data: Datum[]; unit: string }> = {
    commissions_mois: { data: donneesComm, unit: 'DH' },
    top_produits: { data: donneesTopProd, unit: 'DH' },
    ca_produit: { data: donneesCaProd, unit: 'DH' },
    objectif: { data: [], unit: '' },
    pipeline: { data: donneesPipe, unit: '' },
    leads_source: { data: donneesSrc, unit: '' },
  };

  return (
    <>
      <div className="page-head">
        <h1>Graphiques & indicateurs — {session.cabinetNom}</h1>
        <p>Choisissez les indicateurs à afficher, et le type de graphe pour chaque section.</p>
      </div>

      {/* --- Choix des indicateurs --- */}
      <section className="section">
        <header><h2>Indicateurs à afficher</h2><span className="count">{visibles.length} sélectionné(s)</span></header>
        <form method="get" style={{ padding: 16, display: 'grid', gap: 12 }}>
          <input type="hidden" name="appl" value="1" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {INDICATEURS.map((i) => (
              <label key={i.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" name="ind" value={i.key} defaultChecked={visibles.includes(i.key)} style={{ width: 'auto' }} />
                {i.label}
              </label>
            ))}
          </div>
          <div>
            <button type="submit" className="btn">Afficher</button>
          </div>
        </form>
      </section>

      {/* --- Sections graphiques --- */}
      <div className="chart-grid">
        {INDICATEURS.filter((i) => visibles.includes(i.key)).map((i) => {
          const actif = i.types.length ? typeDe(i.param, i.types[0]) : '';
          const { data, unit } = donneesDe[i.key];
          return (
            <section key={i.key} className="section" style={{ marginBottom: 0 }}>
              {enTete(i.label, i.param, i.types, actif)}
              {i.key === 'objectif' ? (
                ind.troObj > 0 ? (
                  <Gauge value={ind.troReal} max={ind.troObj} unit="aff." caption={`${ind.troReal} / ${ind.troObj} affaires nouvelles`} />
                ) : (
                  <p className="lg-empty" style={{ padding: 24 }}>Objectif non défini.</p>
                )
              ) : (
                graphe(actif, data, unit)
              )}
            </section>
          );
        })}
        {visibles.length === 0 && (
          <section className="section" style={{ marginBottom: 0 }}>
            <div className="empty">Aucun indicateur sélectionné. Cochez-en au moins un ci-dessus.</div>
          </section>
        )}
      </div>
    </>
  );
}
