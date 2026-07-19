'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { setSessionCookie, type Session } from '@/lib/session';
import { getPiloteTenant, listCabinets } from '@/lib/tenant';
import { ROLES, homePath, type Role } from '@/lib/roles';

// Connexion pilote : pas de mot de passe (tenant unique). On choisit un rôle.
// Les rôles cabinet (charge_clientele, responsable_cabinet) sont rattachés à un cabinet.
export async function login(formData: FormData) {
  const role = String(formData.get('role') ?? '') as Role;
  if (!ROLES.includes(role)) redirect('/login?error=role');

  const tenant = await getPiloteTenant();
  let cabinetId: string | undefined;
  let cabinetNom: string | undefined;

  if (role === 'charge_clientele' || role === 'responsable_cabinet') {
    const cid = String(formData.get('cabinetId') ?? '');
    const cabs = await listCabinets(tenant.id);
    const cab = cabs.find((c) => c.id === cid);
    if (!cab) redirect('/login?error=cabinet');
    cabinetId = cab!.id;
    cabinetNom = cab!.nom;
  }

  const session: Session = { role, tenantId: tenant.id, cabinetId, cabinetNom, iat: Date.now() };
  await setSessionCookie(session);
  redirect(homePath(role));
}

// Connexion par cabinet (choisi par ville). Si un compte nominatif est rattaché
// au cabinet, on l'utilise (pour garder les délégations liées à ce userId) ;
// sinon on ouvre une session cabinet générique.
export async function loginCabinet(formData: FormData) {
  const cabinetId = String(formData.get('cabinetId') ?? '');
  const tenant = await getPiloteTenant();
  const cab = await prisma.cabinet.findFirst({ where: { id: cabinetId, tenantId: tenant.id } });
  if (!cab) redirect('/login?error=cabinet');

  // Compte nominatif rattaché à ce cabinet : responsable en priorité, sinon chargé.
  const user =
    (await prisma.user.findFirst({
      where: { tenantId: tenant.id, actif: true, role: 'responsable_cabinet', cabinetId: cab!.id },
    })) ??
    (await prisma.user.findFirst({
      where: { tenantId: tenant.id, actif: true, role: 'charge_clientele', cabinetId: cab!.id },
    }));

  const role: Role = (user?.role as Role) ?? 'charge_clientele';
  const session: Session = {
    role,
    tenantId: tenant.id,
    cabinetId: cab!.id,
    cabinetNom: cab!.nom,
    userId: user?.id,
    userNom: user?.nom ?? user?.email ?? undefined,
    iat: Date.now(),
  };
  await setSessionCookie(session);
  redirect(homePath(role));
}

// Connexion « en tant que » une personne (compte nominatif). Le rôle, le cabinet
// et le nom viennent du compte : la session porte alors userId (pour les délégations).
export async function loginAsUser(formData: FormData) {
  const userId = String(formData.get('userId') ?? '');
  const tenant = await getPiloteTenant();
  const user = await prisma.user.findFirst({ where: { id: userId, tenantId: tenant.id, actif: true } });
  if (!user) redirect('/login?error=user');

  const role = user!.role as Role;
  if (!ROLES.includes(role)) redirect('/login?error=user');

  let cabinetNom: string | undefined;
  if (user!.cabinetId) {
    const cab = await prisma.cabinet.findUnique({ where: { id: user!.cabinetId } });
    cabinetNom = cab?.nom;
  }

  const session: Session = {
    role,
    tenantId: tenant.id,
    cabinetId: user!.cabinetId ?? undefined,
    cabinetNom,
    userId: user!.id,
    userNom: user!.nom ?? user!.email,
    iat: Date.now(),
  };
  await setSessionCookie(session);
  redirect(homePath(role));
}
