import 'server-only';
import { prisma } from './prisma';

// Pilote = un seul tenant (Direction), identifié par codeUnique 'PILOTE'.
// Quand le SaaS deviendra multi-Direction, ce lookup sera remplacé par le tenant
// résolu depuis l'auth Google du client connecté.
export const TENANT_CODE = 'PILOTE';

export async function getPiloteTenant() {
  const tenant = await prisma.client.findUnique({ where: { codeUnique: TENANT_CODE } });
  if (!tenant) {
    throw new Error(
      `Tenant ${TENANT_CODE} introuvable — lance "npm run prisma:seed" à la racine du projet.`,
    );
  }
  return tenant;
}

export async function listCabinets(tenantId: string) {
  return prisma.cabinet.findMany({
    where: { tenantId },
    orderBy: { nom: 'asc' },
    select: { id: true, nom: true, code: true, ville: true, type: true },
  });
}

export async function listCompagnies(tenantId: string) {
  return prisma.compagnie.findMany({
    where: { tenantId, actif: true },
    orderBy: { nom: 'asc' },
    select: { id: true, code: true, nom: true },
  });
}
