'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getSession, type Session } from '@/lib/session';
import { estRoleReseau } from '@/lib/roles';
import { ACTIONS_CORRECTIVES } from '@/lib/actions-correctives';
import { superieurDirect, periodeCourante, chiffresPeriode } from '@/lib/rapports';

// Actions du module Rapports d'activité.
// Règles : l'AUTEUR envoie un rapport à son supérieur direct (calculé) ;
// l'auteur ET le destinataire peuvent échanger dans le fil ; répondre marque « répondu ».

function basePath(session: Session): string {
  return estRoleReseau(session.role) ? '/direction/rapports-activite' : '/cabinet/rapports-activite';
}

async function requireNamed(): Promise<Session & { userId: string }> {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!session!.userId) redirect(`${basePath(session!)}?error=compte`);
  return session as Session & { userId: string };
}

export async function envoyerRapport(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);

  const type = formData.get('type') === 'hebdo' ? 'hebdo' : 'mensuel';

  const auteur = await prisma.user.findUnique({
    where: { id: s.userId },
    select: { id: true, tenantId: true, role: true, cabinetId: true },
  });
  if (!auteur) redirect(`${back}?error=compte`);

  const sup = await superieurDirect(auteur!);
  if (!sup) redirect(`${back}?error=pas_superieur`);

  const { label, debut, fin } = periodeCourante(type);
  const chiffres = await chiffresPeriode(s.tenantId, { cabinetId: auteur!.cabinetId, debut, fin });

  const actions = formData
    .getAll('actions')
    .map(String)
    .filter((a) => a in ACTIONS_CORRECTIVES);

  const moralRaw = String(formData.get('moral') ?? '');
  const moral = ['bien', 'moyen', 'difficile'].includes(moralRaw) ? moralRaw : null;

  await prisma.rapport.create({
    data: {
      tenantId: s.tenantId,
      auteurId: auteur!.id,
      destinataireId: sup!.id,
      cabinetId: auteur!.cabinetId,
      type,
      periodeLabel: label,
      periodeDebut: debut,
      periodeFin: fin,
      caRealise: chiffres.caRealise,
      nbAffaires: chiffres.nbAffaires,
      nbLeads: chiffres.nbLeads,
      difficultes: String(formData.get('difficultes') ?? '').trim() || null,
      actions,
      actionsTexte: String(formData.get('actionsTexte') ?? '').trim() || null,
      besoins: String(formData.get('besoins') ?? '').trim() || null,
      moral,
    },
  });
  revalidatePath(back);
  redirect(`${back}?ok=envoye`);
}

/** Répondre dans le fil d'un rapport (auteur ou destinataire). Marque « répondu » / « lu ». */
export async function repondreRapport(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);
  const rapportId = String(formData.get('rapportId') ?? '');
  const corps = String(formData.get('corps') ?? '').trim();
  if (!corps) redirect(`${back}?error=corps`);

  const r = await prisma.rapport.findFirst({ where: { id: rapportId, tenantId: s.tenantId } });
  if (!r || (r.auteurId !== s.userId && r.destinataireId !== s.userId)) redirect(`${back}?error=droit`);

  await prisma.rapportMessage.create({
    data: { tenantId: s.tenantId, rapportId, auteurId: s.userId, corps },
  });

  // Statut : si le destinataire répond → « répondu » ; sinon on garde/le passe « lu ».
  const estDestinataire = r!.destinataireId === s.userId;
  await prisma.rapport.update({
    where: { id: rapportId },
    data: {
      statut: estDestinataire ? 'repondu' : r!.statut === 'envoye' ? 'lu' : r!.statut,
      ...(estDestinataire && !r!.luLe ? { luLe: new Date() } : {}),
    },
  });
  revalidatePath(back);
  redirect(`${back}?ok=repondu&ouvrir=${rapportId}`);
}

/** Marquer un rapport reçu comme lu (destinataire uniquement). */
export async function marquerLu(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);
  const rapportId = String(formData.get('rapportId') ?? '');
  const r = await prisma.rapport.findFirst({ where: { id: rapportId, tenantId: s.tenantId } });
  if (!r || r.destinataireId !== s.userId) redirect(`${back}?error=droit`);
  if (r!.statut === 'envoye') {
    await prisma.rapport.update({ where: { id: rapportId }, data: { statut: 'lu', luLe: new Date() } });
  }
  revalidatePath(back);
  redirect(`${back}?ok=lu&ouvrir=${rapportId}`);
}
