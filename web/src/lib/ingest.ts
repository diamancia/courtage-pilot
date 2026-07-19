import 'server-only';
import { prisma } from '@/lib/prisma';
import { boiteSurveillee } from '@/lib/gmail';
import { listerMailsEntrants, lireMail, type MailEntrant } from '@/lib/gmail-read';
import { qualifier, claudeDisponible } from '@/lib/qualify';
import { estCritique } from '@/lib/keywords';
import { resoudreRoutage } from '@/lib/routing';
import { formaterMail } from '@/lib/mail-template';

// Ingestion des mails entrants : lit la boîte surveillée, déduit l'origine du flux
// depuis l'expéditeur, qualifie, route, et enregistre un EmailTraite + un brouillon
// de transfert. Idempotent : la contrainte unique (tenantId, gmailMessageId) empêche
// tout doublon, et on re-vérifie avant d'écrire.

const SEUIL_CONFIANCE = 0.8;

export type Origine = 'client' | 'compagnie' | 'interne';

export type LigneIngestion = {
  objet: string;
  expediteur: string;
  type: string;
  origine: Origine;
  destinataire: string | null;
  statut: string;
};

export type ResultatIngestion = {
  importes: number;
  ignores: number; // déjà connus
  erreurs: string[];
  lignes: LigneIngestion[];
};

/** Domaine d'une adresse e-mail (« a@b.com » -> « b.com »). */
function domaine(email: string): string {
  return email.split('@')[1]?.toLowerCase() ?? '';
}

type Annuaire = { domainesCompagnie: Map<string, { id: string; nom: string }>; boite: string };

/** Prépare une fois pour toutes la correspondance domaine -> compagnie. */
async function chargerAnnuaire(tenantId: string): Promise<Annuaire> {
  const contacts = await prisma.contactCompagnie.findMany({
    where: { tenantId, actif: true },
    select: { email: true, compagnie: { select: { id: true, nom: true } } },
  });
  const domainesCompagnie = new Map<string, { id: string; nom: string }>();
  for (const c of contacts) {
    const d = domaine(c.email);
    if (d && !domainesCompagnie.has(d)) domainesCompagnie.set(d, c.compagnie);
  }
  return { domainesCompagnie, boite: (boiteSurveillee() ?? '').toLowerCase() };
}

/**
 * Déduit l'origine du flux depuis l'expéditeur :
 * - la boîte elle-même  -> interne (mail qu'on s'est envoyé)
 * - domaine d'un contact du répertoire -> compagnie (+ on identifie laquelle)
 * - sinon -> client
 */
export function deduireOrigine(
  fromEmail: string,
  annuaire: Annuaire,
): { origine: Origine; compagnieId: string | null; compagnieNom: string | null } {
  const email = fromEmail.toLowerCase();
  if (annuaire.boite && email === annuaire.boite) {
    return { origine: 'interne', compagnieId: null, compagnieNom: null };
  }
  const comp = annuaire.domainesCompagnie.get(domaine(email));
  if (comp) return { origine: 'compagnie', compagnieId: comp.id, compagnieNom: comp.nom };
  return { origine: 'client', compagnieId: null, compagnieNom: null };
}

/** Traite un mail : qualification -> routage -> persistance. Renvoie null si déjà connu. */
async function traiterMail(tenantId: string, mail: MailEntrant, annuaire: Annuaire): Promise<LigneIngestion | null> {
  const deja = await prisma.emailTraite.findFirst({
    where: { tenantId, gmailMessageId: mail.id },
    select: { id: true },
  });
  if (deja) return null;

  const { origine, compagnieId, compagnieNom } = deduireOrigine(mail.fromEmail, annuaire);
  const prop = await qualifier(mail.objet, mail.corps, claudeDisponible() ? 'claude' : 'mots-cles');
  const critique = estCritique(prop.type);
  const routage = await resoudreRoutage(tenantId, prop.type, prop.sousType, compagnieId);
  const confiant = prop.confiance >= SEUIL_CONFIANCE;

  // Un dossier critique, mal identifié, non routé ou peu sûr passe par la Direction.
  const statut =
    critique || prop.type === 'non_identifie' || routage.introuvable || !confiant ? 'pending_review' : 'traite';

  const email = await prisma.emailTraite.create({
    data: {
      tenantId,
      gmailMessageId: mail.id,
      cabinetId: null, // mail reçu par le réseau : pas rattaché à un cabinet
      typeClassifie: prop.type,
      confiance: prop.confiance,
      statut,
      origineFlux: origine,
      dataExtraite: {
        source: 'gmail',
        objet: mail.objet,
        corps: mail.corps.slice(0, 5000),
        expediteurNom: mail.fromNom,
        expediteurEmail: mail.fromEmail,
        recuLe: mail.recuLe.toISOString(),
        moteur: prop.moteur,
        critique,
        justification: prop.justification,
        departement: routage.departementNom,
        destinataireEmail: routage.destinataireEmail,
        destinataireSource: routage.source,
        compagnie: compagnieNom,
      },
    },
  });

  // Brouillon de transfert vers le service compétent (validé/envoyé par la Direction).
  if (routage.destinataireEmail) {
    const mailPret = formaterMail({
      type: prop.type,
      sousType: prop.sousType,
      objet: mail.objet,
      corps: mail.corps.slice(0, 5000),
      champs: { montantSinistre: '', numeroReference: '', montantGeste: '', clientNom: mail.fromNom || mail.fromEmail },
      commentaire: `Mail reçu de ${mail.fromEmail} (origine : ${origine}) — transféré automatiquement.`,
      cabinetNom: `Réception ${origine}`,
      departementNom: routage.departementNom,
      destinataireNom: routage.destinataireNom,
      destinataireEmail: routage.destinataireEmail,
      delaiCibleJours: routage.delaiCibleJours,
    });
    await prisma.reponseAuto.create({
      data: {
        tenantId,
        emailTraiteId: email.id,
        objet: mailPret.objet,
        destinataireNom: routage.destinataireNom,
        destinataireEmail: routage.destinataireEmail,
        contenu: mailPret.corps,
        statut: 'brouillon',
      },
    });
  }

  return {
    objet: mail.objet,
    expediteur: mail.fromEmail,
    type: prop.type,
    origine,
    destinataire: routage.destinataireEmail,
    statut,
  };
}

/**
 * Relève la boîte : lit les mails reçus depuis `apres` (AAAA/MM/JJ) et les ingère.
 * Ne lève pas : les erreurs par mail sont collectées pour être affichées.
 */
export async function ingererMails(
  tenantId: string,
  opts: { apres: string; max?: number },
): Promise<ResultatIngestion> {
  const res: ResultatIngestion = { importes: 0, ignores: 0, erreurs: [], lignes: [] };
  const annuaire = await chargerAnnuaire(tenantId);

  let ids: string[];
  try {
    ids = await listerMailsEntrants(opts.apres, opts.max ?? 20);
  } catch (e) {
    res.erreurs.push(e instanceof Error ? e.message : 'Lecture de la boîte impossible.');
    return res;
  }

  for (const id of ids) {
    try {
      const mail = await lireMail(id);
      if (!mail) continue;
      const ligne = await traiterMail(tenantId, mail, annuaire);
      if (ligne) {
        res.importes++;
        res.lignes.push(ligne);
      } else {
        res.ignores++;
      }
    } catch (e) {
      res.erreurs.push(`Mail ${id} : ${e instanceof Error ? e.message : 'erreur inconnue'}`);
    }
  }
  return res;
}
