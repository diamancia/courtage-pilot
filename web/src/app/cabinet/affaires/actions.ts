'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { estRoleCabinet } from '@/lib/roles';
import { PRODUIT_CODES } from '@/lib/products';

async function requireCabinet() {
  const s = await getSession();
  if (!s || !estRoleCabinet(s.role) || !s.cabinetId) redirect('/login');
  return s!;
}

const STATUTS = new Set(['en_cours', 'gagnee', 'perdue']);

// Enregistrer une affaire apportée (production) → base de la commission d'apport.
export async function creerAffaireApportee(formData: FormData) {
  const s = await requireCabinet();
  const produit = String(formData.get('produit') ?? '');
  if (!PRODUIT_CODES.has(produit)) redirect('/cabinet/affaires?error=produit');

  const prime = Number(String(formData.get('prime') ?? '').replace(',', '.'));
  const campagne = String(formData.get('campagne') ?? '').trim() || null;
  const statut = String(formData.get('statut') ?? 'gagnee');

  await prisma.affaire.create({
    data: {
      tenantId: s.tenantId,
      cabinetId: s.cabinetId!,
      type: 'apport',
      sousType: produit,
      prime: Number.isFinite(prime) && prime > 0 ? prime : null,
      campagne,
      statut: STATUTS.has(statut) ? statut : 'gagnee',
      apporteurId: s.userId ?? null, // attribué à la personne connectée (compte nominatif)
    },
  });
  revalidatePath('/cabinet/affaires');
  revalidatePath('/direction/apporteurs');
  redirect('/cabinet/affaires?ok=cree');
}

// Supprimer une affaire apportée (seulement les siennes).
export async function supprimerAffaireApportee(formData: FormData) {
  const s = await requireCabinet();
  const id = String(formData.get('id') ?? '');
  const aff = await prisma.affaire.findFirst({
    where: { id, tenantId: s.tenantId, cabinetId: s.cabinetId, type: 'apport' },
  });
  if (!aff) redirect('/cabinet/affaires?error=introuvable');
  await prisma.affaire.delete({ where: { id } });
  revalidatePath('/cabinet/affaires');
  revalidatePath('/direction/apporteurs');
  redirect('/cabinet/affaires?ok=supprime');
}
