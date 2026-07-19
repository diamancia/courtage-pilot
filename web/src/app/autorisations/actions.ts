'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { homePath } from '@/lib/roles';

// Demande d'autorisation faite par une personne connectée (compte nominatif).
// Elle remonte à l'admin (écran /direction/admin) pour approbation ou refus.
export async function demanderAutorisation(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/login');
  const back = String(formData.get('back') ?? '') || homePath(s!.role);

  // Sans compte nominatif, on ne peut pas rattacher la demande à quelqu'un.
  if (!s!.userId) redirect(`${back}?dem=anonyme`);

  const capability = String(formData.get('capability') ?? '').trim();
  if (!capability) redirect(`${back}?dem=vide`);
  const message = String(formData.get('message') ?? '').trim() || null;

  // Évite les doublons : une seule demande « en attente » par capacité et par personne.
  const dejaEnAttente = await prisma.demandeAutorisation.findFirst({
    where: { tenantId: s!.tenantId, userId: s!.userId, capability, statut: 'en_attente' },
  });
  if (!dejaEnAttente) {
    await prisma.demandeAutorisation.create({
      data: {
        tenantId: s!.tenantId,
        userId: s!.userId!,
        demandeurNom: s!.userNom ?? '—',
        capability,
        message,
      },
    });
  }
  revalidatePath('/direction/admin');
  redirect(`${back}?dem=ok`);
}
