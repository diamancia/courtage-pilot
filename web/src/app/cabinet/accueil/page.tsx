import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { BRANCHES } from '@/lib/products';
import { calculerCommission } from '@/lib/commissions';
import { indicateursCles } from '@/lib/indicateurs';
import { HubCards, type HubItem } from '@/components/HubCards';
import { IndicateursTete } from '@/components/IndicateursTete';
import { Donut, LineChart, Gauge, topNplusAutres } from '@/components/Charts';

const MOIS_COURT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

export const dynamic = 'force-dynamic';

const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);

function dh(n: number | null | undefined) {
  return n ? `${Math.round(n).toLocaleString('fr-FR')} DH` : '0 DH';
}

// Statut du lead → libellé + prochaine action suggérée (pas de champ dédié : dérivé).
const STATUT_INFO: Record<string, { label: string; badge: string; action: string }> = {
  dans_le_pipe: { label: 'Dans le pipe', badge: 'neutral', action: 'Qualifier / relancer' },
  en_negociation: { label: 'En négociation', badge: 'warn', action: 'Finaliser la proposition' },
  realise: { label: 'Signé', badge: 'ok', action: 'Suivi client' },
  perdu: { label: 'Perdu', badge: 'danger', action: 'Clôturé' },
};

export default async function CabinetAccueil() {
  const session = await getSession();
  if (!session) redirect('/login');

  // Sans cabinet rattaché (connexion par rôle réseau), on garde un accueil simple.
  if (!session.cabinetId) {
    const items: HubItem[] = [
      { href: '/cabinet', title: 'Injecter un flux', desc: 'Qualifier une demande et la remonter', icon: 'injection', tone: 1 },
      { href: '/cabinet/leads', title: 'Prospects', desc: 'Pipeline commercial', icon: 'leads', tone: 0 },
      { href: '/cabinet/affaires', title: 'Commissions', desc: 'Affaires apportées', icon: 'commissions', tone: 2 },
    ];
    return (
      <>
        <div className="page-head">
          <h1>Bonjour 👋</h1>
          <p>Choisissez une rubrique.</p>
        </div>
        <HubCards items={items} layout="modules" />
      </>
    );
  }

  // Part de commission de la personne connectée (fixée par la direction, sinon défaut).
  const me = session.userId
    ? await prisma.user.findUnique({ where: { id: session.userId }, select: { partApporteur: true } })
    : null;
  const maPart = me?.partApporteur ?? null;

  const now = new Date();
  const debutMois = new Date(now.getFullYear(), now.getMonth(), 1);
  const debutAnnee = new Date(now.getFullYear(), 0, 1);

  const [leads, affairesAnnee, cabinet] = await Promise.all([
    prisma.lead.findMany({
      where: { tenantId: session.tenantId, cabinetId: session.cabinetId },
      orderBy: { montantPotentiel: 'desc' },
      select: { id: true, nom: true, contact: true, produitVise: true, montantPotentiel: true, statut: true },
    }),
    prisma.affaire.findMany({
      where: {
        tenantId: session.tenantId,
        cabinetId: session.cabinetId,
        type: 'apport',
        ...(session.userId ? { apporteurId: session.userId } : {}),
        createdAt: { gte: debutAnnee },
      },
      select: { sousType: true, prime: true, createdAt: true },
    }),
    prisma.cabinet.findUnique({ where: { id: session.cabinetId }, select: { code: true } }),
  ]);
  const affairesMois = affairesAnnee.filter((a) => a.createdAt >= debutMois);

  // --- KPI ---
  const actifs = leads.filter((l) => l.statut === 'dans_le_pipe' || l.statut === 'en_negociation');
  const realises = leads.filter((l) => l.statut === 'realise').length;
  const caPrevisionnel = actifs.reduce((s, l) => s + (l.montantPotentiel ?? 0), 0);
  const tauxConversion = leads.length ? Math.round((realises / leads.length) * 1000) / 10 : 0;
  const commissionsMois = affairesMois.reduce((s, a) => s + calculerCommission(a.sousType, a.prime, maPart), 0);
  const aQualifier = leads.filter((l) => l.statut === 'dans_le_pipe').length;

  // --- Graphiques (Rapports & analytiques : aperçu sur l'accueil) ---
  // Commissions par mois (année en cours) → courbe de progression.
  const commParMois = MOIS_COURT.map((label) => ({ label, value: 0 }));
  for (const a of affairesAnnee) {
    commParMois[a.createdAt.getMonth()].value += calculerCommission(a.sousType, a.prime, maPart);
  }
  const commParMoisArrondi = commParMois
    .slice(0, now.getMonth() + 1)
    .map((d) => ({ label: d.label, value: Math.round(d.value) }));

  // Top produits apportés (année) → camembert simplifié « top 3 + Autres ».
  const parProduit = new Map<string, number>();
  for (const a of affairesAnnee) {
    const label = a.sousType ? (PRODUIT_LABEL[a.sousType] ?? a.sousType) : 'Autre';
    parProduit.set(label, (parProduit.get(label) ?? 0) + calculerCommission(a.sousType, a.prime, maPart));
  }
  const topProduits = topNplusAutres(
    [...parProduit.entries()].map(([label, value]) => ({ label, value: Math.round(value) })),
    3,
  );

  // Indicateurs de tête (TRO · CA du mois · croissance) — mêmes chiffres que le réseau.
  const ind = await indicateursCles(session.tenantId, { cabinetId: session.cabinetId, code: cabinet?.code });

  // --- Prospects-clés à haut potentiel (hors perdus), triés par montant ---
  const cibles = leads.filter((l) => l.statut !== 'perdu').slice(0, 6);

  const modules: HubItem[] = [
    {
      href: '/cabinet',
      title: 'Saisie & qualification',
      desc: 'Qualifier les demandes entrantes avant remontée',
      icon: 'injection',
      tone: 1,
      stat: `${aQualifier} à qualifier`,
      cta: 'Nouveau dossier',
    },
    {
      href: '/cabinet/leads',
      title: 'Pipeline commercial',
      desc: 'Suivre le parcours, de la prise de contact à la signature',
      icon: 'leads',
      tone: 0,
      stat: `${dh(caPrevisionnel)} · ${actifs.length} dossiers`,
      cta: 'Voir le pipeline',
    },
    {
      href: '/cabinet/affaires',
      title: 'Performance & commissions',
      desc: 'Vos affaires apportées et commissions gagnées',
      icon: 'commissions',
      tone: 2,
      stat: `${dh(commissionsMois)} ce mois`,
      cta: 'Voir le relevé',
    },
  ];

  return (
    <>
      <div className="page-head">
        <h1>Bonjour{session.userNom ? `, ${session.userNom}` : ''} 👋</h1>
        <p>{session.cabinetNom} — voici votre activité en un coup d’œil.</p>
      </div>

      {/* --- Indicateurs de tête : TRO · CA du mois · croissance --- */}
      <IndicateursTete ind={ind} />

      {/* --- Bande de 4 indicateurs opérationnels --- */}
      <div className="kpi-grid kpi-grid--4">
        <div className="kpi">
          <div className="label">💰 CA prévisionnel</div>
          <div className="value">{dh(caPrevisionnel)}</div>
        </div>
        <div className="kpi">
          <div className="label">📈 Taux de conversion</div>
          <div className="value">{tauxConversion} %</div>
        </div>
        <div className="kpi">
          <div className="label">👥 Leads actifs</div>
          <div className="value">{actifs.length}</div>
        </div>
        <div className="kpi">
          <div className="label">🏆 Commissions (mois)</div>
          <div className="value">{dh(commissionsMois)}</div>
        </div>
      </div>

      {/* --- 3 cartes-modules illustrées --- */}
      <HubCards items={modules} layout="modules" />

      {/* --- Aperçu graphique (extrait de « Rapports & analytiques ») --- */}
      <div className="chart-grid" style={{ marginTop: 24 }}>
        <section className="section" style={{ marginBottom: 0 }}>
          <header><h2>🎯 Objectif annuel</h2></header>
          {ind.troObj > 0 ? (
            <Gauge
              value={ind.troReal}
              max={ind.troObj}
              unit="aff."
              caption={`${ind.troReal} affaire(s) réalisée(s) sur un objectif de ${ind.troObj} affaires nouvelles / an`}
            />
          ) : (
            <p className="lg-empty" style={{ padding: 24 }}>Objectif non défini pour ce cabinet.</p>
          )}
        </section>

        <section className="section" style={{ marginBottom: 0 }}>
          <header><h2>📈 Commissions par mois</h2></header>
          <LineChart unit="DH" data={commParMoisArrondi} />
        </section>

        <section className="section" style={{ marginBottom: 0 }}>
          <header><h2>🥧 Top produits (commission)</h2></header>
          <Donut unit="DH" data={topProduits} />
        </section>
      </div>

      {/* --- Prospects-clés à haut potentiel --- */}
      <section className="section" style={{ marginTop: 24 }}>
        <header>
          <h2>Prospects-clés à haut potentiel</h2>
          <span className="count">{cibles.length}</span>
        </header>
        <div className="table-wrap">
          {cibles.length === 0 ? (
            <div className="empty">Aucun prospect pour l’instant. Créez-en un dans « Gestion prospects ».</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Nom client</th>
                  <th>Type de risque</th>
                  <th>Prime potentielle</th>
                  <th>Statut</th>
                  <th>Prochaine action</th>
                </tr>
              </thead>
              <tbody>
                {cibles.map((l) => {
                  const info = STATUT_INFO[l.statut] ?? STATUT_INFO.dans_le_pipe;
                  return (
                    <tr key={l.id}>
                      <td>
                        {l.nom}
                        {l.contact ? <div className="mono" style={{ fontSize: 11 }}>{l.contact}</div> : null}
                      </td>
                      <td>{l.produitVise ? (PRODUIT_LABEL[l.produitVise] ?? l.produitVise) : '—'}</td>
                      <td><span className="money">{dh(l.montantPotentiel)}</span></td>
                      <td><span className={`badge ${info.badge}`}>{info.label}</span></td>
                      <td>{info.action}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
