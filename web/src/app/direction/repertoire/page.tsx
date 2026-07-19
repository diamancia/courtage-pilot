import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { prisma } from '@/lib/prisma';
import { ajouterContact, modifierContact, toggleContact, modifierDestinataireInterne } from './actions';

export const dynamic = 'force-dynamic';

export default async function RepertoirePage({
  searchParams,
}: {
  searchParams: Promise<{ compagnie?: string; ok?: string }>;
}) {
  const session = (await getSession())!;
  if (!can(session.role, 'repertoire')) redirect('/direction/flux');
  const tenantId = session.tenantId;
  const { compagnie: compagnieId, ok } = await searchParams;

  const [compagnies, departements, nbContacts] = await Promise.all([
    prisma.compagnie.findMany({
      where: { tenantId },
      orderBy: { nom: 'asc' },
      include: { _count: { select: { contacts: true } } },
    }),
    prisma.departement.findMany({
      where: { tenantId, actif: true },
      orderBy: { nom: 'asc' },
      include: { destinataires: { where: { actif: true }, take: 1 } },
    }),
    prisma.contactCompagnie.count({ where: { tenantId } }),
  ]);

  const selected = compagnieId ? compagnies.find((c) => c.id === compagnieId) : null;
  const contacts = selected
    ? await prisma.contactCompagnie.findMany({
        where: { tenantId, compagnieId: selected.id },
        orderBy: { serviceNom: 'asc' },
      })
    : [];

  const flash: Record<string, string> = {
    ajoute: 'Contact ajouté.',
    modifie: 'Contact mis à jour.',
    interne: 'Destinataire interne mis à jour.',
    erreur: 'Nom et email requis.',
  };

  return (
    <>
      <div className="page-head">
        <h1>Répertoire des destinataires</h1>
        <p>Éditez les vrais contacts (compagnies) et emails internes — c’est vers eux que partiront les envois.</p>
      </div>

      {ok && (
        <p className={`badge ${ok === 'erreur' ? 'danger' : 'ok'}`} style={{ marginBottom: 16 }}>
          {ok === 'erreur' ? '' : '✓ '}{flash[ok] ?? 'Fait.'}
        </p>
      )}

      <div className="kpi-grid">
        <div className="kpi"><div className="label">Compagnies</div><div className="value">{compagnies.length}</div></div>
        <div className="kpi"><div className="label">Contacts compagnie</div><div className="value">{nbContacts}</div></div>
        <div className="kpi"><div className="label">Services internes</div><div className="value">{departements.length}</div></div>
      </div>

      {/* Sélecteur de compagnie */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {compagnies.map((c) => (
          <Link
            key={c.id}
            href={`/direction/repertoire?compagnie=${c.id}`}
            className="chip"
            style={selected?.id === c.id ? { borderColor: 'var(--brand)', color: 'var(--brand)' } : undefined}
          >
            {c.nom} · {c._count.contacts}
          </Link>
        ))}
      </div>

      {selected ? (
        <>
          <section className="section">
            <header>
              <h2>Ajouter un contact — {selected.nom}</h2>
            </header>
            <form action={ajouterContact} style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
              <input type="hidden" name="compagnieId" value={selected.id} />
              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">Service</span>
                <select name="serviceCode" required defaultValue="">
                  <option value="" disabled>—</option>
                  {departements.map((d) => <option key={d.id} value={d.code}>{d.nom}</option>)}
                </select>
              </label>
              <label className="field" style={{ margin: 0 }}><span className="lbl">Nom *</span><input name="nom" required /></label>
              <label className="field" style={{ margin: 0 }}><span className="lbl">Email *</span><input name="email" required type="email" /></label>
              <label className="field" style={{ margin: 0 }}><span className="lbl">Téléphone</span><input name="telephone" /></label>
              <label className="field" style={{ margin: 0 }}><span className="lbl">Fonction</span><input name="fonction" /></label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}><button className="btn block">Ajouter</button></div>
            </form>
          </section>

          <section className="section">
            <header><h2>Contacts — {selected.nom}</h2><span className="count">{contacts.length}</span></header>
            <div className="table-wrap">
              {contacts.length === 0 ? (
                <div className="empty">Aucun contact. Ajoutez-en un ci-dessus.</div>
              ) : (
                <table>
                  <thead>
                    <tr><th>Service</th><th>Nom</th><th>Email</th><th>Fonction</th><th>Actif</th><th></th></tr>
                  </thead>
                  <tbody>
                    {contacts.map((ct) => (
                      <tr key={ct.id} style={ct.actif ? undefined : { opacity: 0.5 }}>
                        <td>{ct.serviceNom ?? ct.serviceCode}</td>
                        <td colSpan={3} style={{ padding: 6 }}>
                          <form action={modifierContact} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <input type="hidden" name="id" value={ct.id} />
                            <input name="nom" defaultValue={ct.nom} style={{ width: 150 }} />
                            <input name="email" defaultValue={ct.email} style={{ width: 200 }} />
                            <input name="fonction" defaultValue={ct.fonction ?? ''} placeholder="fonction" style={{ width: 120 }} />
                            <button className="btn ghost" style={{ padding: '4px 10px' }}>Enregistrer</button>
                          </form>
                        </td>
                        <td>{ct.actif ? <span className="badge ok">oui</span> : <span className="badge neutral">non</span>}</td>
                        <td>
                          <form action={toggleContact}>
                            <input type="hidden" name="id" value={ct.id} />
                            <button className="btn ghost" style={{ padding: '4px 10px' }}>{ct.actif ? 'Désactiver' : 'Activer'}</button>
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
      ) : (
        <section className="section">
          <div className="empty">Sélectionnez une compagnie ci-dessus pour éditer ses contacts.</div>
        </section>
      )}

      {/* Services internes éditables */}
      <section className="section">
        <header><h2>Services internes (réseau)</h2><span className="count">{departements.length}</span></header>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Service</th><th>Code</th><th>Destinataire interne (nom + email)</th><th></th></tr>
            </thead>
            <tbody>
              {departements.map((d) => {
                const dest = d.destinataires[0];
                return (
                  <tr key={d.id}>
                    <td>{d.nom}</td>
                    <td className="mono">{d.code}</td>
                    <td colSpan={2} style={{ padding: 6 }}>
                      <form action={modifierDestinataireInterne} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <input type="hidden" name="departementId" value={d.id} />
                        <input name="nom" defaultValue={dest?.nom ?? ''} placeholder="Nom" style={{ width: 180 }} />
                        <input name="email" defaultValue={dest?.email ?? ''} placeholder="email" type="email" required style={{ width: 220 }} />
                        <button className="btn ghost" style={{ padding: '4px 10px' }}>Enregistrer</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
