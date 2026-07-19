'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { qualifier, type Moteur, type Proposition } from '@/lib/qualify';
import { estCritique } from '@/lib/keywords';
import { estRoleCabinet } from '@/lib/roles';
import { resoudreRoutage, type RoutageResolu } from '@/lib/routing';
import { formaterMail } from '@/lib/mail-template';
import { TYPE_AFFAIRE_CODES, PRODUIT_CODES } from '@/lib/products';
import { envoyerEmailGmail } from '@/lib/gmail';

// --- 1) Analyse (proposition, ne persiste rien) ------------------------------
export type AnalyseResultat = { proposition: Proposition; routage: RoutageResolu };

export async function analyserAction(
  objet: string,
  corps: string,
  moteur: Moteur,
  compagnieId?: string | null,
): Promise<AnalyseResultat> {
  const session = await getSession();
  if (!session || !estRoleCabinet(session.role)) redirect('/login');
  const proposition = await qualifier(objet, corps, moteur);
  const routage = await resoudreRoutage(
    session!.tenantId,
    proposition.type,
    proposition.sousType,
    compagnieId || null,
  );
  return { proposition, routage };
}

// --- 2) Recalcul du routage quand l'utilisateur change type/produit/compagnie -
export async function previewRoutageAction(
  type: string,
  sousType: string | null,
  compagnieId?: string | null,
): Promise<RoutageResolu> {
  const session = await getSession();
  if (!session || !estRoleCabinet(session.role)) redirect('/login');
  return resoudreRoutage(session!.tenantId, type, sousType || null, compagnieId || null);
}

// --- 3) Enregistrement de l'injection (persistance complète) ------------------
export async function enregistrerInjection(formData: FormData) {
  const session = await getSession();
  if (!session || !estRoleCabinet(session.role) || !session.cabinetId) redirect('/login');

  const get = (k: string) => String(formData.get(k) ?? '').trim();
  const objet = get('objet');
  const corps = get('corps');
  const type = get('type');
  const sousTypeRaw = get('sousType');
  const origineRaw = get('origine');
  const montantSinistre = get('montantSinistre') || null;
  const numeroReference = get('numeroReference') || null;
  const montantGeste = get('montantGeste') || null;
  const clientNom = get('clientNom') || null;
  const commentaire = get('commentaire') || null;
  const moteur = (get('moteur') as Moteur) || 'mots-cles';
  const confiance = Number(get('confiance')) || null;
  const compagnieId = get('compagnieId') || null;
  const origineFluxRaw = get('origineFlux');
  const origineFlux =
    origineFluxRaw === 'client' || origineFluxRaw === 'compagnie' || origineFluxRaw === 'interne'
      ? origineFluxRaw
      : null;

  if (!objet && !corps) redirect('/cabinet?error=vide');

  const sousType = sousTypeRaw && PRODUIT_CODES.has(sousTypeRaw) ? sousTypeRaw : null;
  const origine = origineRaw === 'client' || origineRaw === 'reseau' ? origineRaw : null;

  const routage = await resoudreRoutage(session!.tenantId, type, sousType, compagnieId);
  const confiant = confiance == null || confiance >= 0.8;
  const critique = estCritique(type);
  // Un dossier critique passe TOUJOURS par validation Direction (jamais auto-traité).
  const statut =
    critique || type === 'non_identifie' || routage.introuvable || !confiant ? 'pending_review' : 'traite';

  // Dérogation : si le cabinet est dérogé, les envois NON critiques (fiables + routés)
  // partent sans validation Direction. Les critiques restent soumis à validation.
  const derog = await prisma.derogation.findUnique({ where: { cabinetId: session!.cabinetId! } });
  const autoEnvoi = Boolean(derog?.actif) && !critique && confiant && !routage.introuvable;

  const champs = { montantSinistre, numeroReference, montantGeste, clientNom };
  const mail = formaterMail({
    type,
    sousType,
    objet,
    corps,
    champs,
    commentaire,
    cabinetNom: session!.cabinetNom ?? 'Cabinet',
    departementNom: routage.departementNom,
    destinataireNom: routage.destinataireNom,
    destinataireEmail: routage.destinataireEmail,
    delaiCibleJours: routage.delaiCibleJours,
  });

  // EmailTraite : trace du flux qualifié (id d'injection manuelle, pas Gmail).
  const email = await prisma.emailTraite.create({
    data: {
      tenantId: session!.tenantId,
      cabinetId: session!.cabinetId!,
      gmailMessageId: `inj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      typeClassifie: type,
      confiance,
      statut,
      origineFlux,
      referenceDossier: numeroReference,
      dataExtraite: {
        objet,
        corps,
        ...champs,
        commentaire,
        moteur,
        origine,
        critique,
        departement: routage.departementNom,
        destinataireEmail: routage.destinataireEmail,
        destinataireSource: routage.source,
        compagnie: routage.compagnieNom,
      },
    },
  });

  // Affaire si le type en génère une.
  if (TYPE_AFFAIRE_CODES.has(type)) {
    await prisma.affaire.create({
      data: {
        tenantId: session!.tenantId,
        cabinetId: session!.cabinetId!,
        type,
        sousType,
        origine: type === 'reclamation' ? origine : null,
        statut: 'ouvert',
      },
    });
  }

  // Geste commercial si un montant de geste est saisi.
  if (montantGeste) {
    await prisma.gesteCommercial.create({
      data: {
        tenantId: session!.tenantId,
        cabinetId: session!.cabinetId!,
        emailTraiteId: email.id,
        clientNom,
        branche: sousType,
        montantDemande: Number(montantGeste) || null,
        statut: 'en_attente_validation',
      },
    });
  }

  // Réponse : brouillon (validation Direction) OU auto-envoyée si dérogation active.
  // Cabinet dérogé → on tente le vrai envoi Gmail tout de suite. Si l'envoi échoue
  // (jeton expiré, adresse invalide…), on retombe en brouillon pour que la Direction
  // reprenne la main — on ne marque jamais « envoyé » à tort.
  let envoye = false;
  if (autoEnvoi && routage.destinataireEmail) {
    const envoi = await envoyerEmailGmail({
      to: routage.destinataireEmail,
      objet: mail.objet,
      corps: mail.corps,
    });
    envoye = envoi.ok;
  }

  await prisma.reponseAuto.create({
    data: {
      tenantId: session!.tenantId,
      emailTraiteId: email.id,
      objet: mail.objet,
      destinataireNom: routage.destinataireNom,
      destinataireEmail: routage.destinataireEmail,
      contenu: mail.corps,
      statut: envoye ? 'envoye' : 'brouillon',
      validePar: envoye ? 'derogation' : null,
      envoyeLe: envoye ? new Date() : null,
    },
  });
  if (envoye) {
    await prisma.emailTraite.update({ where: { id: email.id }, data: { emailEnvoyeLe: new Date() } });
  }

  revalidatePath('/direction/flux');
  revalidatePath('/direction/envois');
  revalidatePath('/cabinet');
  redirect(envoye ? '/cabinet?ok=envoye' : '/cabinet?ok=1');
}
