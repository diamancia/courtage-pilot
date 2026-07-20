import 'server-only';
import { prisma } from './prisma';
import type { Session } from './session';

// Périmètre de visibilité (dérogation) : liste des cabinetId qu'un rôle réseau a le
// droit de voir. Vide = TOUS (défaut). Accordé/retiré par l'admin ou le directeur.

export async function perimetreDe(session: Session): Promise<string[]> {
  // Connexion par rôle (sans compte nominatif) → pas de restriction possible.
  if (!session.userId) return [];
  const u = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { perimetreCabinets: true },
  });
  return u?.perimetreCabinets ?? [];
}

/** Fragment Prisma `where` pour restreindre par cabinet (vide = aucun filtre). */
export function filtreCabinet(perimetre: string[]): { cabinetId?: { in: string[] } } {
  return perimetre.length > 0 ? { cabinetId: { in: perimetre } } : {};
}
