import 'server-only';
import { prisma } from '@/lib/prisma';
import { ROLES, ROLE_NIVEAU, type Role } from '@/lib/roles';

// Helpers du module « Rapports d'activité » : rapport periodique qu'une personne
// remplit et envoie a son superieur direct, qui lit et repond (fil facon mail).

export const MORAL_LABEL: Record<string, string> = {
  bien: '😊 Bien',
  moyen: '😐 Moyen',
  difficile: '😟 Difficile',
};

export const TYPE_RAPPORT_LABEL: Record<string, string> = {
  hebdo: 'Hebdomadaire',
  mensuel: 'Mensuel',
};

export const STATUT_RAPPORT_BADGE: Record<string, { label: string; cls: string }> = {
  envoye: { label: 'Envoyé', cls: 'neutral' },
  lu: { label: 'Lu', cls: 'warn' },
  repondu: { label: 'Répondu', cls: 'ok' },
  archive: { label: 'Archivé', cls: 'neutral' },
};

/** Rôle du supérieur direct (niveau juste au-dessus ; le directeur remonte à l'admin). */
function roleSuperieur(role: Role): Role | null {
  const niveau = ROLE_NIVEAU[role];
  const cible = ROLES.find((r) => ROLE_NIVEAU[r] === niveau + 1);
  return cible ?? null;
}

/**
 * Trouve le supérieur direct d'un auteur (compte nominatif).
 * - charge_clientele : d'abord le responsable de SON cabinet, sinon l'animateur.
 * - autres rôles : la personne du niveau juste au-dessus dans le réseau.
 */
export async function superieurDirect(auteur: {
  tenantId: string;
  role: string;
  cabinetId: string | null;
  id: string;
}): Promise<{ id: string; nom: string | null; email: string; role: string } | null> {
  const role = auteur.role as Role;

  // Cas chargé de clientèle : privilégier le responsable de son cabinet.
  if (role === 'charge_clientele' && auteur.cabinetId) {
    const respCab = await prisma.user.findFirst({
      where: {
        tenantId: auteur.tenantId,
        actif: true,
        role: 'responsable_cabinet',
        cabinetId: auteur.cabinetId,
        id: { not: auteur.id },
      },
      select: { id: true, nom: true, email: true, role: true },
    });
    if (respCab) return respCab;
  }

  // Sinon : remonter niveau par niveau jusqu'à trouver quelqu'un.
  let courant: Role | null = role;
  while (courant) {
    const sup = roleSuperieur(courant);
    if (!sup) return null;
    const u = await prisma.user.findFirst({
      where: { tenantId: auteur.tenantId, actif: true, role: sup, id: { not: auteur.id } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, nom: true, email: true, role: true },
    });
    if (u) return u;
    courant = sup; // personne à ce niveau : on monte encore
  }
  return null;
}

/** Période courante selon le type (hebdo = semaine en cours, mensuel = mois en cours). */
export function periodeCourante(type: 'hebdo' | 'mensuel', ref = new Date()): {
  label: string;
  debut: Date;
  fin: Date;
} {
  if (type === 'hebdo') {
    // Semaine du lundi au dimanche + numéro de semaine ISO.
    const d = new Date(ref);
    const jour = (d.getDay() + 6) % 7; // 0 = lundi
    const lundi = new Date(d.getFullYear(), d.getMonth(), d.getDate() - jour, 0, 0, 0);
    const dimanche = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + 6, 23, 59, 59);
    return { label: `Semaine ${numeroSemaineISO(lundi)} · ${lundi.getFullYear()}`, debut: lundi, fin: dimanche };
  }
  const debut = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0);
  const fin = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59);
  const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  return { label: `${MOIS[ref.getMonth()]} ${ref.getFullYear()}`, debut, fin };
}

function numeroSemaineISO(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const diff = (date.getTime() - firstThursday.getTime()) / 86400000;
  return 1 + Math.round((diff - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

/**
 * Chiffres figés (snapshot) d'un rapport pour une période et un périmètre donnés.
 * caRealise = somme des primes des affaires ; nbAffaires = nombre ; nbLeads = leads créés.
 * Si cabinetId fourni : borné à ce cabinet. Sinon : tout le tenant (rôle réseau sans cabinet).
 */
export async function chiffresPeriode(
  tenantId: string,
  opts: { cabinetId?: string | null; debut: Date; fin: Date },
): Promise<{ caRealise: number; nbAffaires: number; nbLeads: number }> {
  const filtreCab = opts.cabinetId ? { cabinetId: opts.cabinetId } : {};
  const [agg, nbLeads] = await Promise.all([
    prisma.affaire.aggregate({
      where: { tenantId, ...filtreCab, createdAt: { gte: opts.debut, lte: opts.fin } },
      _sum: { prime: true },
      _count: true,
    }),
    prisma.lead.count({
      where: { tenantId, ...filtreCab, createdAt: { gte: opts.debut, lte: opts.fin } },
    }),
  ]);
  return { caRealise: Math.round(agg._sum.prime ?? 0), nbAffaires: agg._count, nbLeads };
}
