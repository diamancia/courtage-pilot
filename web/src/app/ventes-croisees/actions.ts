'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { PRODUIT_CODES } from '@/lib/products';

// Actions « Ventes croisées ».
// - enregistrerReglageVc : ADMIN (habilitations) fixe le seuil + les produits proposables.
// - creerVenteCroisee : le chargé (rôle cabinet) ouvre une opportunité + commentaire.
// - mettreAJourVc : le créateur OU un rôle cabinet (responsable) enrichit / change le statut.

const STATUTS_VC = new Set(['proposee', 'en_cours', 'concretisee', 'abandonnee']);

export async function enregistrerReglageVc(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!can(session.role, 'habilitations')) redirect('/direction/admin?error=droit');

  const seuilRaw = Number(String(formData.get('seuilPrime') ?? '').replace(',', '.'));
  const seuilPrime = Number.isFinite(seuilRaw) && seuilRaw >= 0 ? seuilRaw : 6000;
  const produits = formData.getAll('produits').map(String).filter((p) => PRODUIT_CODES.has(p));
  const actif = formData.get('actif') === 'on' || formData.get('actif') === 'true';

  await prisma.reglageVenteCroisee.upsert({
    where: { tenantId: session.tenantId },
    update: { seuilPrime, produits, actif },
    create: { tenantId: session.tenantId, seuilPrime, produits, actif },
  });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=vc_reglage');
}

export async function creerVenteCroisee(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/login');
  const back = '/cabinet/ventes-croisees';
  if (!session.cabinetId) redirect(`${back}?error=cabinet`);
  if (!session.userId) redirect(`${back}?error=compte`);

  const clientNom = String(formData.get('clientNom') ?? '').trim();
  const produitPropose = String(formData.get('produitPropose') ?? '');
  if (!clientNom || !PRODUIT_CODES.has(produitPropose)) redirect(`${back}?error=saisie`);

  const primeClient = Math.round(Number(String(formData.get('primeClient') ?? '0')) || 0);
  const produitsActuels = String(formData.get('produitsActuels') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  await prisma.venteCroisee.create({
    data: {
      tenantId: session.tenantId,
      cabinetId: session.cabinetId,
      clientNom,
      clientRef: String(formData.get('clientRef') ?? '') || null,
      produitPropose,
      produitsActuels,
      primeClient,
      commentaire: String(formData.get('commentaire') ?? '').trim() || null,
      creeParId: session.userId,
    },
  });
  revalidatePath(back);
  redirect(`${back}?ok=vc_creee`);
}

export async function mettreAJourVc(formData: FormData) {
  const session = await getSession();
  if (!session) redirect('/login');
  const back = '/cabinet/ventes-croisees';
  if (!session.cabinetId) redirect(`${back}?error=cabinet`);

  const id = String(formData.get('id') ?? '');
  const vc = await prisma.venteCroisee.findFirst({
    where: { id, tenantId: session.tenantId, cabinetId: session.cabinetId },
  });
  if (!vc) redirect(`${back}?error=droit`);

  const statutRaw = String(formData.get('statut') ?? '');
  const statut = STATUTS_VC.has(statutRaw) ? statutRaw : vc!.statut;
  const commentaire = String(formData.get('commentaire') ?? '').trim();

  await prisma.venteCroisee.update({
    where: { id },
    data: { statut, ...(commentaire ? { commentaire } : {}) },
  });
  revalidatePath(back);
  redirect(`${back}?ok=vc_maj`);
}
