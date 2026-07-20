'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { can, ROLES, type Role } from '@/lib/roles';
import { STATUT_DEMANDE_CODES } from '@/lib/products';
import { envoyerEmailGmail } from '@/lib/gmail';
import { versCode } from '@/lib/options';

// Valider/envoyer : capacité 'validerEnvoi' (responsable_reseau, admin).
async function requireDirection() {
  const session = await getSession();
  if (!session || !can(session.role, 'validerEnvoi')) redirect('/login');
  return session!;
}

// Création/désactivation de comptes + technique : réservé admin.
async function requireAdmin() {
  const session = await getSession();
  if (!session || !can(session.role, 'admin')) redirect('/login');
  return session!;
}

// Déléguer un droit / approuver une demande : admin ET directeur commercial.
async function requireHabilitations() {
  const session = await getSession();
  if (!session || !can(session.role, 'habilitations')) redirect('/login');
  return session!;
}

// Fixer le périmètre de visibilité (dérogation) d'un rôle réseau : admin/directeur.
// Cases cochées vides = TOUS les cabinets (aucune restriction).
export async function fixerPerimetre(formData: FormData) {
  const s = await requireHabilitations();
  const userId = String(formData.get('userId') ?? '');
  const u = await prisma.user.findFirst({ where: { id: userId, tenantId: s.tenantId } });
  if (!u) redirect('/direction/admin?error=user');
  const demandes = formData.getAll('cabinetId').map(String).filter(Boolean);
  // On ne garde que des cabinets réels du tenant (sécurité).
  const valides = await prisma.cabinet.findMany({
    where: { tenantId: s.tenantId, id: { in: demandes } },
    select: { id: true },
  });
  await prisma.user.update({ where: { id: userId }, data: { perimetreCabinets: valides.map((c) => c.id) } });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=perimetre');
}

// Gestion des commissions (part des apporteurs) : capacité 'commissions'.
async function requireCommissions() {
  const session = await getSession();
  if (!session || !can(session.role, 'commissions')) redirect('/login');
  return session!;
}

// Fixer la part de commission d'un apporteur (saisie en %, stockée en fraction).
export async function fixerPartApporteur(formData: FormData) {
  const s = await requireCommissions();
  const userId = String(formData.get('userId') ?? '');
  const brut = String(formData.get('part') ?? '').replace(',', '.').trim();
  const u = await prisma.user.findFirst({ where: { id: userId, tenantId: s.tenantId } });
  if (!u) redirect('/direction/apporteurs?error=user');
  // Vide = revenir à la valeur par défaut (null). Sinon 0..100 % -> fraction.
  let part: number | null = null;
  if (brut !== '') {
    const pct = Number(brut);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) redirect('/direction/apporteurs?error=part');
    part = Math.round((pct / 100) * 10000) / 10000;
  }
  await prisma.user.update({ where: { id: userId }, data: { partApporteur: part } });
  revalidatePath('/direction/apporteurs');
  redirect('/direction/apporteurs?ok=part');
}

// Mise à jour du suivi (statut demande) : capacité 'tousCabinets' (vue réseau).
async function requireReseau() {
  const session = await getSession();
  if (!session || !can(session.role, 'tousCabinets')) redirect('/login');
  return session!;
}

// Accorder/retirer une dérogation d'envoi à un cabinet : réservé admin.
export async function toggleDerogation(formData: FormData) {
  const session = await getSession();
  if (!session || !can(session.role, 'derogations')) redirect('/login');
  const cabinetId = String(formData.get('cabinetId') ?? '');
  const actif = String(formData.get('actif') ?? '') === '1';
  const cab = await prisma.cabinet.findFirst({ where: { id: cabinetId, tenantId: session.tenantId } });
  if (!cab) redirect('/direction/admin?error=cabinet');
  await prisma.derogation.upsert({
    where: { cabinetId },
    update: { actif, accordePar: 'admin' },
    create: { tenantId: session.tenantId, cabinetId, actif, accordePar: 'admin' },
  });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=derogation');
}

// --- Créer un compte nominatif (admin) ----------------------------------------
export async function creerUtilisateur(formData: FormData) {
  const s = await requireAdmin();
  const nom = String(formData.get('nom') ?? '').trim();
  const role = String(formData.get('role') ?? '') as Role;
  const cabinetIdRaw = String(formData.get('cabinetId') ?? '').trim();
  if (!nom) redirect('/direction/admin?error=nom');
  if (!ROLES.includes(role)) redirect('/direction/admin?error=role');

  // Les rôles cabinet doivent être rattachés à un cabinet.
  const roleCabinet = role === 'charge_clientele' || role === 'responsable_cabinet';
  const cabinetId = roleCabinet && cabinetIdRaw ? cabinetIdRaw : null;
  if (roleCabinet && !cabinetId) redirect('/direction/admin?error=cabinet_requis');

  // Email interne unique dérivé du nom (identifiant technique, non délivrable).
  const base = versCode(nom) || 'user';
  let email = `${base}@pilote.local`;
  let n = 1;
  while (await prisma.user.findFirst({ where: { tenantId: s.tenantId, email } })) {
    email = `${base}${++n}@pilote.local`;
  }

  await prisma.user.create({
    data: { tenantId: s.tenantId, nom, email, role, cabinetId, actif: true },
  });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=user');
}

// --- Activer / désactiver un compte (admin) -----------------------------------
export async function toggleUtilisateur(formData: FormData) {
  const s = await requireAdmin();
  const userId = String(formData.get('userId') ?? '');
  const actif = String(formData.get('actif') ?? '') === '1';
  const u = await prisma.user.findFirst({ where: { id: userId, tenantId: s.tenantId } });
  if (!u) redirect('/direction/admin?error=user');
  await prisma.user.update({ where: { id: userId }, data: { actif } });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=user');
}

// --- Accorder un droit délégué à une personne (admin, direct) ------------------
export async function accorderDelegation(formData: FormData) {
  const s = await requireHabilitations();
  const userId = String(formData.get('userId') ?? '');
  const capability = String(formData.get('capability') ?? '').trim();
  if (!capability) redirect('/direction/admin?error=cap');
  const u = await prisma.user.findFirst({ where: { id: userId, tenantId: s.tenantId } });
  if (!u) redirect('/direction/admin?error=user');
  await prisma.delegation.upsert({
    where: { tenantId_userId_capability: { tenantId: s.tenantId, userId, capability } },
    update: { actif: true, accordePar: s.userNom ?? 'admin' },
    create: { tenantId: s.tenantId, userId, capability, actif: true, accordePar: s.userNom ?? 'admin' },
  });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=delegation');
}

// --- Retirer un droit délégué (admin) -----------------------------------------
export async function retirerDelegation(formData: FormData) {
  const s = await requireHabilitations();
  const id = String(formData.get('id') ?? '');
  const d = await prisma.delegation.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!d) redirect('/direction/admin?error=delegation');
  await prisma.delegation.update({ where: { id }, data: { actif: false } });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=delegation');
}

// --- Approuver une demande d'autorisation (admin) → accorde le droit -----------
export async function approuverDemande(formData: FormData) {
  const s = await requireHabilitations();
  const id = String(formData.get('id') ?? '');
  const dem = await prisma.demandeAutorisation.findFirst({ where: { id, tenantId: s.tenantId, statut: 'en_attente' } });
  if (!dem) redirect('/direction/admin?error=demande');
  await prisma.$transaction([
    prisma.delegation.upsert({
      where: { tenantId_userId_capability: { tenantId: s.tenantId, userId: dem.userId, capability: dem.capability } },
      update: { actif: true, accordePar: s.userNom ?? 'admin' },
      create: { tenantId: s.tenantId, userId: dem.userId, capability: dem.capability, actif: true, accordePar: s.userNom ?? 'admin' },
    }),
    prisma.demandeAutorisation.update({
      where: { id },
      data: { statut: 'approuve', decidePar: s.userNom ?? 'admin', decideLe: new Date() },
    }),
  ]);
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=approuve');
}

// --- Refuser une demande d'autorisation (admin) -------------------------------
export async function refuserDemande(formData: FormData) {
  const s = await requireHabilitations();
  const id = String(formData.get('id') ?? '');
  const dem = await prisma.demandeAutorisation.findFirst({ where: { id, tenantId: s.tenantId, statut: 'en_attente' } });
  if (!dem) redirect('/direction/admin?error=demande');
  await prisma.demandeAutorisation.update({
    where: { id },
    data: { statut: 'refuse', decidePar: s.userNom ?? 'admin', decideLe: new Date() },
  });
  revalidatePath('/direction/admin');
  redirect('/direction/admin?ok=refuse');
}

type Champs = { id: string; objet: string; destinataireEmail: string; contenu: string };

function lire(formData: FormData): Champs {
  return {
    id: String(formData.get('id') ?? ''),
    objet: String(formData.get('objet') ?? '').trim(),
    destinataireEmail: String(formData.get('destinataireEmail') ?? '').trim(),
    contenu: String(formData.get('contenu') ?? ''),
  };
}

/** Vérifie que la réponse appartient bien au tenant courant. */
async function charger(tenantId: string, id: string) {
  const rep = await prisma.reponseAuto.findFirst({ where: { id, tenantId } });
  if (!rep) redirect('/direction/envois?error=introuvable');
  return rep!;
}

// --- Enregistrer les modifications (objet, destinataire = transfert, corps) ----
export async function modifierReponse(formData: FormData) {
  const s = await requireDirection();
  const c = lire(formData);
  await charger(s.tenantId, c.id);
  await prisma.reponseAuto.update({
    where: { id: c.id },
    data: { objet: c.objet, destinataireEmail: c.destinataireEmail, contenu: c.contenu },
  });
  revalidatePath('/direction/envois');
  redirect('/direction/envois?ok=modifie');
}

// --- Valider (prêt à envoyer) -------------------------------------------------
export async function validerReponse(formData: FormData) {
  const s = await requireDirection();
  const c = lire(formData);
  await charger(s.tenantId, c.id);
  await prisma.reponseAuto.update({
    where: { id: c.id },
    data: {
      objet: c.objet,
      destinataireEmail: c.destinataireEmail,
      contenu: c.contenu,
      statut: 'valide',
      validePar: 'direction',
    },
  });
  revalidatePath('/direction/envois');
  redirect('/direction/envois?ok=valide');
}

// --- Envoyer (marque envoyé ; vrai envoi Gmail à brancher une fois OAuth prêt) -
export async function envoyerReponse(formData: FormData) {
  const s = await requireDirection();
  const c = lire(formData);
  const rep = await charger(s.tenantId, c.id);
  if (!c.destinataireEmail) redirect('/direction/envois?error=destinataire');

  // On enregistre d'abord les éventuelles retouches (objet/destinataire/corps) : si
  // l'envoi échoue, l'éditeur ne perd rien et peut réessayer.
  await prisma.reponseAuto.update({
    where: { id: c.id },
    data: { objet: c.objet, destinataireEmail: c.destinataireEmail, contenu: c.contenu },
  });

  // Envoi réel via Gmail (OAuth du réseau). Les adresses fictives @pilote.test sont
  // simulées (aucun mail réel), le reste part pour de vrai.
  const envoi = await envoyerEmailGmail({ to: c.destinataireEmail, objet: c.objet, corps: c.contenu });
  if (!envoi.ok) {
    redirect(`/direction/envois?error=gmail&msg=${encodeURIComponent(envoi.erreur)}`);
  }

  await prisma.reponseAuto.update({
    where: { id: c.id },
    data: {
      statut: 'envoye',
      validePar: 'direction',
      envoyeLe: new Date(),
    },
  });
  await prisma.emailTraite.update({
    where: { id: rep.emailTraiteId },
    data: { emailEnvoyeLe: new Date() },
  });
  revalidatePath('/direction/envois');
  revalidatePath('/direction/flux');
  redirect(`/direction/envois?ok=${envoi.simule ? 'envoye_simule' : 'envoye'}`);
}

// --- Mettre à jour le statut de la demande (cycle de vie du dossier) -----------
export async function updateStatutDemande(formData: FormData) {
  const s = await requireReseau();
  const id = String(formData.get('emailId') ?? '');
  const statut = String(formData.get('statutDemande') ?? '');
  if (!STATUT_DEMANDE_CODES.has(statut)) redirect('/direction/flux?error=statut');
  const email = await prisma.emailTraite.findFirst({ where: { id, tenantId: s.tenantId } });
  if (!email) redirect('/direction/flux?error=introuvable');
  await prisma.emailTraite.update({ where: { id }, data: { statutDemande: statut } });
  revalidatePath('/direction/flux');
  redirect('/direction/flux?ok=statut');
}

// --- Rejeter ------------------------------------------------------------------
export async function rejeterReponse(formData: FormData) {
  const s = await requireDirection();
  const id = String(formData.get('id') ?? '');
  await charger(s.tenantId, id);
  await prisma.reponseAuto.update({ where: { id }, data: { statut: 'rejete' } });
  revalidatePath('/direction/envois');
  redirect('/direction/envois?ok=rejete');
}
