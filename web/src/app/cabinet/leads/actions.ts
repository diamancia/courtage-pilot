'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { estRoleCabinet } from '@/lib/roles';
import { aDroit } from '@/lib/droits';
import { LEAD_STATUT_CODES } from '@/lib/products';
import { ajouterOption, LISTE } from '@/lib/options';

async function requireCabinet() {
  const session = await getSession();
  if (!session || !estRoleCabinet(session.role) || !session.cabinetId) redirect('/login');
  return session!;
}

// --- Créer un lead / prospect -------------------------------------------------
export async function creerLead(formData: FormData) {
  const s = await requireCabinet();
  const nom = String(formData.get('nom') ?? '').trim();
  if (!nom) redirect('/cabinet/leads?error=nom');

  const montant = Number(String(formData.get('montantPotentiel') ?? '').replace(',', '.'));
  await prisma.lead.create({
    data: {
      tenantId: s.tenantId,
      cabinetId: s.cabinetId!,
      nom,
      contact: String(formData.get('contact') ?? '').trim() || null,
      telephone: String(formData.get('telephone') ?? '').trim() || null,
      produitVise: String(formData.get('produitVise') ?? '').trim() || null,
      montantPotentiel: Number.isFinite(montant) && montant > 0 ? montant : null,
      source: String(formData.get('source') ?? '').trim() || 'saisie_manuelle',
      typeClient: String(formData.get('typeClient') ?? 'nouveau'),
      statut: 'dans_le_pipe',
    },
  });
  revalidatePath('/cabinet/leads');
  redirect('/cabinet/leads?ok=cree');
}

// --- Changer le statut (avance dans le pipe / gagné / perdu) -------------------
export async function changerStatutLead(formData: FormData) {
  const s = await requireCabinet();
  const id = String(formData.get('id') ?? '');
  const statut = String(formData.get('statut') ?? '');
  if (!LEAD_STATUT_CODES.has(statut)) redirect('/cabinet/leads?error=statut');

  const lead = await prisma.lead.findFirst({ where: { id, tenantId: s.tenantId, cabinetId: s.cabinetId } });
  if (!lead) redirect('/cabinet/leads?error=introuvable');

  await prisma.lead.update({
    where: { id },
    data: { statut, motifPerte: statut === 'perdu' ? String(formData.get('motifPerte') ?? '') || null : null },
  });

  // Réalisé -> on matérialise une conversion (alimente le CA du dashboard).
  if (statut === 'realise') {
    const dejaConverti = await prisma.conversion.findFirst({ where: { tenantId: s.tenantId, leadId: id } });
    if (!dejaConverti) {
      await prisma.conversion.create({
        data: {
          tenantId: s.tenantId,
          leadId: id,
          produit: lead.produitVise ?? 'autre',
          typeVente: lead.typeClient === 'existant' ? 'cross_sell' : 'nouveau_client',
          montantPrime: lead.montantPotentiel,
          dateSignature: new Date(),
        },
      });
    }
  }
  revalidatePath('/cabinet/leads');
  redirect('/cabinet/leads?ok=statut');
}

// --- Ajouter une relance (effort commercial) ----------------------------------
export async function ajouterRelance(formData: FormData) {
  const s = await requireCabinet();
  const leadId = String(formData.get('id') ?? '');
  const lead = await prisma.lead.findFirst({ where: { id: leadId, tenantId: s.tenantId, cabinetId: s.cabinetId } });
  if (!lead) redirect('/cabinet/leads?error=introuvable');

  await prisma.relance.create({
    data: {
      tenantId: s.tenantId,
      leadId,
      canal: String(formData.get('canal') ?? 'appel'),
      resultat: String(formData.get('resultat') ?? '').trim() || null,
      note: String(formData.get('note') ?? '').trim() || null,
    },
  });
  revalidatePath('/cabinet/leads');
  redirect('/cabinet/leads?ok=relance');
}

// --- Ajouter une option à la liste « Source » (capacité gererListes) -----------
export async function ajouterOptionSource(formData: FormData) {
  const s = await requireCabinet();
  if (!(await aDroit(s, 'gererListes'))) redirect('/cabinet/leads?error=droit');
  const label = String(formData.get('nouvelleSource') ?? '').trim();
  if (!label) redirect('/cabinet/leads?error=source_vide');
  await ajouterOption(s.tenantId, LISTE.sourceLead, label, s.role);
  revalidatePath('/cabinet/leads');
  redirect('/cabinet/leads?ok=source_ajoutee');
}
