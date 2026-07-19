import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can, ROLE_LABELS, type Role } from '@/lib/roles';
import { prisma } from '@/lib/prisma';
import { getOptions } from '@/lib/options';
import { BRANCHES } from '@/lib/products';
import { calculerCommission, partApporteur } from '@/lib/commissions';
import { Donut, Histogram } from '@/components/Charts';
import { fixerPartApporteur } from '../actions';

export const dynamic = 'force-dynamic';

const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);

function dh(n: number) {
  return n ? `${Math.round(n).toLocaleString('fr-FR')} DH` : '—';
}

export default async function ApporteursPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const session = (await getSession())!;
  if (!can(session.role, 'tousCabinets')) redirect('/direction/flux');
  const { ok, error } = await searchParams;
  const peutEditer = can(session.role, 'commissions');

  const campagnes = await getOptions(session.tenantId, 'campagne');
  const campLabel = (code: string | null) =>
    code ? (campagnes.find((c) => c.valeur === code)?.label ?? code) : '—';

  const affaires = await prisma.affaire.findMany({
    where: { tenantId: session.tenantId, type: 'apport' },
    orderBy: { createdAt: 'desc' },
    include: {
      apporteur: { select: { id: true, nom: true, email: true, role: true, partApporteur: true } },
      cabinet: { select: { nom: true } },
    },
  });

  // Agrégation par apporteur (interne = commercial cabinet / animateur commercial / ...).
  type Ligne = {
    userId: string | null;
    nom: string;
    role: string | null;
    cabinet: string;
    part: number | null;
    nb: number;
    prime: number;
    commission: number;
  };
  const parApporteur = new Map<string, Ligne>();
  for (const a of affaires) {
    const key = a.apporteurId ?? 'non_attribue';
    const part = a.apporteur?.partApporteur ?? null;
    const ligne =
      parApporteur.get(key) ??
      ({
        userId: a.apporteur?.id ?? null,
        nom: a.apporteur?.nom ?? a.apporteur?.email ?? 'Non attribué',
        role: a.apporteur?.role ?? null,
        cabinet: a.cabinet?.nom ?? '—',
        part,
        nb: 0,
        prime: 0,
        commission: 0,
      } as Ligne);
    ligne.nb += 1;
    ligne.prime += a.prime ?? 0;
    ligne.commission += calculerCommission(a.sousType, a.prime, part);
    parApporteur.set(key, ligne);
  }
  const lignes = [...parApporteur.values()].sort((a, b) => b.commission - a.commission);

  const totPrime = affaires.reduce((s, a) => s + (a.prime ?? 0), 0);
  const totCommission = affaires.reduce(
    (s, a) => s + calculerCommission(a.sousType, a.prime, a.apporteur?.partApporteur ?? null),
    0,
  );

  return (
    <>
      <div className="page-head">
        <h1>Apporteurs d’affaires — réseau</h1>
        <p>Portefeuille apporté par chaque personne du réseau et commission d’apport (part × taux compagnie × prime).</p>
      </div>

      {ok === 'part' && <p className="badge ok" style={{ marginBottom: 16 }}>✓ Part de commission mise à jour.</p>}
      {error === 'part' && <p className="badge danger" style={{ marginBottom: 16 }}>Part invalide (0 à 100).</p>}

      <div className="kpi-grid">
        <div className="kpi"><div className="label">Apporteurs</div><div className="value">{lignes.length}</div></div>
        <div className="kpi"><div className="label">Affaires apportées</div><div className="value">{affaires.length}</div></div>
        <div className="kpi"><div className="label">Prime portefeuille</div><div className="value">{dh(totPrime)}</div></div>
        <div className="kpi"><div className="label">Commissions totales</div><div className="value">{dh(totCommission)}</div></div>
      </div>

      {lignes.length > 0 && (
        <div className="chart-grid" style={{ marginBottom: 24 }}>
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>Commissions par apporteur</h2></header>
            <Donut unit="DH" data={lignes.map((l) => ({ label: l.nom, value: Math.round(l.commission) }))} />
          </section>
          <section className="section" style={{ marginBottom: 0 }}>
            <header><h2>Prime de portefeuille par apporteur</h2></header>
            <Histogram unit="DH" data={lignes.map((l) => ({ label: l.nom.split(' ')[0], value: Math.round(l.prime) }))} />
          </section>
        </div>
      )}

      <section className="section">
        <header>
          <h2>Par apporteur</h2>
          <span className="count">part = % de la commission compagnie reversé à l’apporteur</span>
        </header>
        <div className="table-wrap">
          {lignes.length === 0 ? (
            <div className="empty">Aucune affaire apportée pour l’instant.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Apporteur</th><th>Rôle (interne)</th><th>Cabinet</th>
                  <th>Affaires</th><th>Prime portefeuille</th><th>Part</th><th>Commission</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i}>
                    <td>{l.nom}</td>
                    <td>{l.role ? (ROLE_LABELS[l.role as Role] ?? l.role) : '—'}</td>
                    <td>{l.cabinet}</td>
                    <td>{l.nb}</td>
                    <td>{dh(l.prime)}</td>
                    <td>
                      {l.userId && peutEditer ? (
                        <form action={fixerPartApporteur} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <input type="hidden" name="userId" value={l.userId} />
                          <input
                            name="part"
                            defaultValue={l.part != null ? Math.round(l.part * 100) : ''}
                            placeholder={`${Math.round(partApporteur(l.part) * 100)}`}
                            inputMode="decimal"
                            style={{ width: 60, padding: '4px 6px' }}
                          />
                          <span style={{ color: 'var(--text-muted)' }}>%</span>
                          <button className="btn ghost" style={{ padding: '4px 8px', fontSize: 11 }}>OK</button>
                        </form>
                      ) : (
                        <span>{Math.round(partApporteur(l.part) * 100)} %{l.part == null ? ' (défaut)' : ''}</span>
                      )}
                    </td>
                    <td><strong>{dh(l.commission)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="section">
        <header><h2>Détail des affaires</h2><span className="count">{affaires.length}</span></header>
        <div className="table-wrap">
          {affaires.length === 0 ? (
            <div className="empty">—</div>
          ) : (
            <table>
              <thead>
                <tr><th>Date</th><th>Apporteur</th><th>Cabinet</th><th>Type d’affaire</th><th>Campagne</th><th>Prime</th><th>Commission</th></tr>
              </thead>
              <tbody>
                {affaires.map((a) => (
                  <tr key={a.id}>
                    <td>{a.createdAt.toLocaleDateString('fr-FR')}</td>
                    <td>{a.apporteur?.nom ?? a.apporteur?.email ?? 'Non attribué'}</td>
                    <td>{a.cabinet?.nom ?? '—'}</td>
                    <td>{a.sousType ? (PRODUIT_LABEL[a.sousType] ?? a.sousType) : '—'}</td>
                    <td>{campLabel(a.campagne)}</td>
                    <td>{dh(a.prime ?? 0)}</td>
                    <td><strong>{dh(calculerCommission(a.sousType, a.prime, a.apporteur?.partApporteur ?? null))}</strong></td>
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
