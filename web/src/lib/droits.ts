import 'server-only';
import { prisma } from '@/lib/prisma';
import { can, type Capability } from '@/lib/roles';
import type { Session } from '@/lib/session';

// Droits EFFECTIFS = ceux du rôle (statiques) + ceux délégués à la personne (en DB).
// `can(role, cap)` reste la base ; `aDroit` y ajoute les délégations du compte connecté.

/** Capacités qu'un admin peut déléguer à une personne (avec libellé lisible). */
export const CAPACITES_DELEGABLES: { cap: Capability; label: string }[] = [
  { cap: 'gererListes', label: 'Gérer les listes déroulantes (ajouter des options)' },
  { cap: 'repertoire', label: 'Gérer le répertoire des destinataires' },
  { cap: 'validerEnvoi', label: 'Valider et envoyer les réponses' },
  { cap: 'commissions', label: 'Fixer les parts de commission des apporteurs' },
  { cap: 'dashboard', label: 'Accéder aux tableaux de bord' },
];

export function labelCapacite(cap: string): string {
  return CAPACITES_DELEGABLES.find((c) => c.cap === cap)?.label ?? cap;
}

/** Capacités actuellement déléguées (actives) à une personne. */
export async function delegationsActives(tenantId: string, userId: string): Promise<Set<string>> {
  const rows = await prisma.delegation.findMany({
    where: { tenantId, userId, actif: true },
    select: { capability: true },
  });
  return new Set(rows.map((r) => r.capability));
}

/**
 * Droit effectif : vrai si le RÔLE l'autorise, OU si la personne connectée a une
 * délégation active pour cette capacité.
 */
export async function aDroit(session: Session, cap: Capability): Promise<boolean> {
  if (can(session.role, cap)) return true;
  if (!session.userId) return false;
  const deleguees = await delegationsActives(session.tenantId, session.userId);
  return deleguees.has(cap);
}
