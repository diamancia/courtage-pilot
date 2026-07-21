import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getPiloteTenant } from '@/lib/tenant';
import { ROLE_LABELS, type Role } from '@/lib/roles';
import { loginAsUser, loginCabinet } from './actions';
import { ThemeToggle } from '@/components/ThemeToggle';

export const dynamic = 'force-dynamic';

// Ce que fait chaque rôle réseau, en une ligne (aide au choix).
const ROLE_RESUME: Record<Role, string> = {
  charge_clientele: 'Injecte des demandes, gère ses leads et ses commissions',
  responsable_cabinet: 'Pilote les cabinets de sa ville et supervise leurs chargés de clientèle',
  animateur_commercial: 'Superviseur fonctionnel : booste les chiffres et remonte le terrain (hors hiérarchie)',
  responsable_reseau: 'Supervise les responsables de cabinet ; valide et envoie',
  directeur_commercial: 'Voit tout, délègue les droits et valide les remontées',
  admin: 'Accès total : comptes, habilitations, technique',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; acces?: string; vue?: string }>;
}) {
  const { error, acces, vue } = await searchParams;
  const tenant = await getPiloteTenant();
  const adminVisible = acces === 'admin';
  const vueCabinets = vue === 'cabinets';

  // Comptes réseau (hors cabinet) : nominatifs. L'admin reste discret.
  const reseauRoles: Role[] = adminVisible
    ? ['directeur_commercial', 'responsable_reseau', 'animateur_commercial', 'admin']
    : ['directeur_commercial', 'responsable_reseau', 'animateur_commercial'];
  const reseau = await prisma.user.findMany({
    where: { tenantId: tenant.id, actif: true, role: { in: reseauRoles } },
    orderBy: [{ role: 'asc' }, { nom: 'asc' }],
    select: { id: true, nom: true, email: true, role: true },
  });

  // Cabinets, rangés par ville (l'accès cabinet se fait en choisissant la ville).
  const cabinets = await prisma.cabinet.findMany({
    where: { tenantId: tenant.id },
    orderBy: [{ ville: 'asc' }, { nom: 'asc' }],
    select: { id: true, nom: true, ville: true },
  });

  return (
    <div className="login-wrap">
      <div className="login-card" style={{ maxWidth: 620 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
          <ThemeToggle />
        </div>

        <h1>
          courtage<span style={{ color: 'var(--brand)' }}>-pilot</span>
        </h1>

        {error === 'user' && (
          <p className="badge danger" style={{ marginBottom: 16 }}>Compte introuvable ou désactivé.</p>
        )}
        {error === 'cabinet' && (
          <p className="badge danger" style={{ marginBottom: 16 }}>Cabinet introuvable.</p>
        )}

        {vueCabinets ? (
          /* ===== Étape 2 : choix du cabinet par ville ===== */
          <>
            <p className="sub">Choisissez la ville du cabinet.</p>
            {cabinets.length === 0 ? (
              <p className="badge warn">Aucun cabinet enregistré.</p>
            ) : (
              <div className="role-grid">
                {cabinets.map((c) => (
                  <form key={c.id} action={loginCabinet}>
                    <input type="hidden" name="cabinetId" value={c.id} />
                    <button type="submit" className="role-btn r-charge_clientele">
                      <span className="rb-nom">{c.ville ?? c.nom}</span>
                      <span className="rb-role">Espace cabinet</span>
                      <span className="rb-sub">{c.nom}</span>
                    </button>
                  </form>
                ))}
              </div>
            )}
            <p style={{ margin: '16px 0 0' }}>
              <Link href="/login" style={{ fontSize: 13, color: 'var(--text-muted)' }}>◂ Retour</Link>
            </p>
          </>
        ) : (
          /* ===== Étape 1 : rôles réseau + entrée « Cabinets par ville » ===== */
          <>
            <p className="sub">Qui êtes-vous ? Choisissez votre accès.</p>
            <div className="role-grid">
              {reseau.map((u) => (
                <form key={u.id} action={loginAsUser}>
                  <input type="hidden" name="userId" value={u.id} />
                  <button type="submit" className={`role-btn r-${u.role}`}>
                    <span className="rb-nom">{u.nom ?? u.email}</span>
                    <span className="rb-role">{ROLE_LABELS[u.role as Role] ?? u.role}</span>
                    <span className="rb-sub">{ROLE_RESUME[u.role as Role] ?? ''}</span>
                  </button>
                </form>
              ))}

              {/* Entrée unique vers les cabinets (choix ensuite par ville). */}
              <Link href="/login?vue=cabinets" className="role-btn r-charge_clientele" style={{ textDecoration: 'none' }}>
                <span className="rb-nom">Cabinets par ville ▸</span>
                <span className="rb-role">Espace cabinet</span>
                <span className="rb-sub">Choisir la ville pour accéder au cabinet</span>
              </Link>
            </div>

            {!adminVisible && (
              <p style={{ textAlign: 'right', margin: '16px 0 0' }}>
                <Link href="/login?acces=admin" style={{ fontSize: 12, color: 'var(--text-muted)' }}>·</Link>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
