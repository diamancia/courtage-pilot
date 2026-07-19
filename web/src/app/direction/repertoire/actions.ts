'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';

// Édition du répertoire : capacité 'repertoire' (responsable_reseau, admin).
async function requireRepertoire() {
  const session = await getSession();
  if (!session || !can(session.role, 'repertoire')) redirect('/login');
  return session!;
}

function back(compagnieId: string | null, ok: string) {
  redirect(`/direction/repertoire${compagnieId ? `?compagnie=${compagnieId}&` : '?'}ok=${ok}`);
}

// --- Ajouter un contact à une compagnie --------------------------------------
export async function ajouterContact(formData: FormData) {
  const s = await requireRepertoire();
  const compagnieId = String(formData.get('compagnieId') ?? '');
  const serviceCode = String(formData.get('serviceCode') ?? '');
  const nom = String(formData.get('nom') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  if (!nom || !email) back(compagnieId, 'erreur');

  const [compagnie, dept] = await Promise.all([
    prisma.compagnie.findFirst({ where: { id: compagnieId, tenantId: s.tenantId } }),
    prisma.departement.findFirst({ where: { tenantId: s.tenantId, code: serviceCode } }),
  ]);
  if (!compagnie || !dept) back(compagnieId, 'erreur');

  await prisma.contactCompagnie.create({
    data: {
      tenantId: s.tenantId,
      compagnieId,
      serviceCode,
      serviceNom: dept!.nom,
      nom,
      email,
      telephone: String(formData.get('telephone') ?? '').trim() || null,
      fonction: String(formData.get('fonction') ?? '').trim() || dept!.nom,
    },
  });
  revalidatePath('/direction/repertoire');
  back(compagnieId, 'ajoute');
}

// --- Modifier un contact ------------------------------------------------------
export async function modifierContact(formData: FormData) {
  const s = await requireRepertoire();
  const id = String(formData.get('id') ?? '');
  const contact = await prisma.contactCompagnie.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!contact) back(null, 'erreur');

  await prisma.contactCompagnie.update({
    where: { id },
    data: {
      nom: String(formData.get('nom') ?? '').trim() || contact!.nom,
      email: String(formData.get('email') ?? '').trim() || contact!.email,
      telephone: String(formData.get('telephone') ?? '').trim() || null,
      fonction: String(formData.get('fonction') ?? '').trim() || null,
    },
  });
  revalidatePath('/direction/repertoire');
  back(contact!.compagnieId, 'modifie');
}

// --- Activer/désactiver un contact -------------------------------------------
export async function toggleContact(formData: FormData) {
  const s = await requireRepertoire();
  const id = String(formData.get('id') ?? '');
  const contact = await prisma.contactCompagnie.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!contact) back(null, 'erreur');
  await prisma.contactCompagnie.update({ where: { id }, data: { actif: !contact!.actif } });
  revalidatePath('/direction/repertoire');
  back(contact!.compagnieId, 'modifie');
}

// --- Éditer le destinataire interne d'un service -----------------------------
export async function modifierDestinataireInterne(formData: FormData) {
  const s = await requireRepertoire();
  const departementId = String(formData.get('departementId') ?? '');
  const nom = String(formData.get('nom') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const dept = await prisma.departement.findFirst({ where: { id: departementId, tenantId: s.tenantId } });
  if (!dept || !email) redirect('/direction/repertoire?ok=erreur');

  const existant = await prisma.destinataire.findFirst({ where: { tenantId: s.tenantId, departementId } });
  if (existant) {
    await prisma.destinataire.update({ where: { id: existant.id }, data: { nom: nom || existant.nom, email } });
  } else {
    await prisma.destinataire.create({
      data: { tenantId: s.tenantId, departementId, nom: nom || `Responsable ${dept.nom}`, email },
    });
  }
  revalidatePath('/direction/repertoire');
  redirect('/direction/repertoire?ok=interne');
}
