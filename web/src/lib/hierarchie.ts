import 'server-only';
import { prisma } from '@/lib/prisma';

// Portée « par ville » du responsable de cabinet.
// Le responsable de cabinet est rattaché à un cabinet (donc à une ville) et supervise
// les chargés de clientèle de TOUS les cabinets de sa ville.

/** Ville d'un cabinet (null si inconnue). */
export async function villeDeCabinet(tenantId: string, cabinetId: string): Promise<string | null> {
  const cab = await prisma.cabinet.findFirst({
    where: { id: cabinetId, tenantId },
    select: { ville: true },
  });
  return cab?.ville ?? null;
}

/**
 * Liste des cabinetId de la même ville qu'un cabinet donné (inclut le cabinet lui-même).
 * Sert de périmètre de supervision au responsable de cabinet.
 */
export async function cabinetsMemeVille(tenantId: string, cabinetId: string): Promise<string[]> {
  const ville = await villeDeCabinet(tenantId, cabinetId);
  if (!ville) return [cabinetId];
  const cabs = await prisma.cabinet.findMany({
    where: { tenantId, ville },
    select: { id: true },
  });
  return cabs.map((c) => c.id);
}
