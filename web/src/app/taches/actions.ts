'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getSession, type Session } from '@/lib/session';
import { estRoleReseau, rolesSubordonnes, type Role } from '@/lib/roles';
import { ACTIONS_CORRECTIVES } from '@/lib/actions-correctives';
import { cabinetsMemeVille } from '@/lib/hierarchie';

// Actions du module Tâches (partagées espace cabinet / espace réseau).
// Règles : on affecte le long de la chaîne de supervision (directeur/admin → tous) ;
// seul l'ASSIGNÉ clôture sa tâche, avec compte-rendu obligatoire ;
// seul le CRÉATEUR peut annuler une tâche non clôturée.

function basePath(session: Session): string {
  return estRoleReseau(session.role) ? '/direction/taches' : '/cabinet/taches';
}

async function requireNamed(): Promise<Session & { userId: string }> {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!session!.userId) redirect(`${basePath(session!)}?error=compte`);
  return session as Session & { userId: string };
}

const CATEGORIES = new Set(['entretien', 'relance', 'visite', 'campagne', 'reunion', 'autre']);

export async function creerTache(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);

  const titre = String(formData.get('titre') ?? '').trim();
  if (!titre) redirect(`${back}?error=titre`);

  const assigneAId = String(formData.get('assigneAId') ?? '');
  const cible = await prisma.user.findFirst({
    where: { id: assigneAId, tenantId: s.tenantId, actif: true },
  });
  if (!cible) redirect(`${back}?error=cible`);

  // Contrôle hiérarchique : rôle de la cible dans les subordonnés autorisés.
  const autorises = rolesSubordonnes(s.role);
  if (!autorises.includes(cible!.role as Role)) redirect(`${back}?error=hierarchie`);
  // Un responsable cabinet n'affecte qu'aux chargés des cabinets de SA VILLE.
  if (s.role === 'responsable_cabinet') {
    const villeCabs = s.cabinetId ? await cabinetsMemeVille(s.tenantId, s.cabinetId) : [];
    if (!cible!.cabinetId || !villeCabs.includes(cible!.cabinetId)) {
      redirect(`${back}?error=hierarchie`);
    }
  }

  const categorieRaw = String(formData.get('categorie') ?? '');
  const echeanceRaw = String(formData.get('echeance') ?? '');
  const echeance = echeanceRaw ? new Date(`${echeanceRaw}T12:00:00`) : null;
  const cabinetIdRaw = String(formData.get('cabinetId') ?? '');

  await prisma.tache.create({
    data: {
      tenantId: s.tenantId,
      titre,
      description: String(formData.get('description') ?? '').trim() || null,
      categorie: CATEGORIES.has(categorieRaw) ? categorieRaw : null,
      priorite: formData.get('priorite') === 'haute' ? 'haute' : 'normale',
      echeance: echeance && !isNaN(echeance.getTime()) ? echeance : null,
      lieu: String(formData.get('lieu') ?? '').trim() || null,
      creeParId: s.userId,
      assigneAId: cible!.id,
      cabinetId: cabinetIdRaw || cible!.cabinetId || (s.cabinetId ?? null),
    },
  });
  revalidatePath(back);
  redirect(`${back}?ok=creee`);
}

export async function demarrerTache(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);
  const id = String(formData.get('id') ?? '');
  const t = await prisma.tache.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!t || t.assigneAId !== s.userId) redirect(`${back}?error=droit`);
  if (t!.statut !== 'a_faire') redirect(`${back}?error=statut`);
  await prisma.tache.update({ where: { id }, data: { statut: 'en_cours' } });
  revalidatePath(back);
  redirect(`${back}?ok=demarree`);
}

export async function cloturerTache(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);
  const id = String(formData.get('id') ?? '');
  const compteRendu = String(formData.get('compteRendu') ?? '').trim();
  if (!compteRendu) redirect(`${back}?error=compte_rendu`);

  const t = await prisma.tache.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!t || t.assigneAId !== s.userId) redirect(`${back}?error=droit`);
  if (t!.statut === 'cloturee' || t!.statut === 'annulee') redirect(`${back}?error=statut`);

  // Plan d'actions correctives (tâches AUTO) : chaque action cochée devient une
  // tâche de suivi pour l'équipe du cabinet concerné (responsable, sinon chargé).
  const actions = formData
    .getAll('actions')
    .map(String)
    .filter((a) => a in ACTIONS_CORRECTIVES);
  let suivi = 0;
  if (actions.length > 0 && t!.type === 'auto' && t!.cabinetId) {
    const villeCabs = await cabinetsMemeVille(s.tenantId, t!.cabinetId);
    const executant =
      (await prisma.user.findFirst({
        where: { tenantId: s.tenantId, actif: true, role: 'responsable_cabinet', cabinetId: { in: villeCabs } },
      })) ??
      (await prisma.user.findFirst({
        where: { tenantId: s.tenantId, actif: true, role: 'charge_clientele', cabinetId: t!.cabinetId },
      }));
    if (executant) {
      for (const a of actions) {
        const def = ACTIONS_CORRECTIVES[a];
        await prisma.tache.create({
          data: {
            tenantId: s.tenantId,
            titre: def.label,
            description: `Action corrective convenue lors de l'entretien « ${t!.titre} ».`,
            categorie: def.categorie,
            priorite: 'haute',
            echeance: new Date(Date.now() + 14 * 24 * 3600 * 1000),
            creeParId: s.userId,
            assigneAId: executant.id,
            cabinetId: t!.cabinetId,
          },
        });
        suivi++;
      }
    }
  }

  const planTexte =
    actions.length > 0
      ? `\n\nPlan d'actions correctives convenu :\n${actions.map((a) => `• ${ACTIONS_CORRECTIVES[a].label}`).join('\n')}${suivi > 0 ? `\n(${suivi} tâche(s) de suivi créée(s) pour l'équipe du cabinet)` : '\n(aucun compte cabinet actif : suivi à affecter manuellement)'}`
      : '';

  await prisma.tache.update({
    where: { id },
    data: { statut: 'cloturee', compteRendu: compteRendu + planTexte, clotureeLe: new Date() },
  });
  revalidatePath(back);
  redirect(`${back}?ok=cloturee`);
}

export async function annulerTache(formData: FormData) {
  const s = await requireNamed();
  const back = basePath(s);
  const id = String(formData.get('id') ?? '');
  const t = await prisma.tache.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!t || t.creeParId !== s.userId) redirect(`${back}?error=droit`);
  if (t!.statut === 'cloturee') redirect(`${back}?error=statut`);
  await prisma.tache.update({ where: { id }, data: { statut: 'annulee' } });
  revalidatePath(back);
  redirect(`${back}?ok=annulee`);
}
