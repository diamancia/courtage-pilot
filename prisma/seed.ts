// courtage-pilot — seed du routage (pilote) : tenant + departements + regles.
// Idempotent (upsert). Source : config/departements.json + config/routing_matrix.json.
// Lancer : npm run prisma:seed (requiert DATABASE_URL).
import { PrismaClient } from '@prisma/client';
import { loadDepartements, loadRoutingMatrix } from '../src/config/index.js';

const prisma = new PrismaClient();

/** Normalise un nom de departement (sans accents, majuscules, espaces compresses). */
function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

async function main(): Promise<void> {
  // 1. Tenant pilote (la Direction supervisante).
  const tenant = await prisma.client.upsert({
    where: { codeUnique: 'PILOTE' },
    update: {},
    create: { codeUnique: 'PILOTE', raisonSociale: 'Direction Pilote', plan: 'pilote' },
  });
  console.log(`[seed] tenant pilote: ${tenant.id}`);

  // 2. Departements (colonne SERVICE du repertoire).
  const { departements } = loadDepartements();
  const deptByNorm = new Map<string, string>(); // nom normalise -> departementId
  for (const d of departements) {
    const dept = await prisma.departement.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: d.code } },
      update: { nom: d.nom },
      create: { tenantId: tenant.id, code: d.code, nom: d.nom },
    });
    deptByNorm.set(norm(d.nom), dept.id);
  }
  console.log(`[seed] ${departements.length} departements upsertes`);

  // 3. Regles de routage (routing_matrix.json), departement resolu par nom normalise.
  const { routage } = loadRoutingMatrix();
  let ok = 0;
  const manquants: string[] = [];
  for (const rule of routage) {
    const departementId = deptByNorm.get(norm(rule.departement));
    if (!departementId) {
      manquants.push(rule.departement);
      continue;
    }
    await prisma.routingRule.upsert({
      where: {
        tenantId_type_sousType: {
          tenantId: tenant.id,
          type: rule.type,
          sousType: rule.sous_type,
        },
      },
      update: { departementId, delaiCibleJours: rule.delai_cible_jours, actif: true },
      create: {
        tenantId: tenant.id,
        type: rule.type,
        sousType: rule.sous_type,
        departementId,
        delaiCibleJours: rule.delai_cible_jours,
      },
    });
    ok++;
  }
  console.log(`[seed] ${ok} regles de routage upsertees`);
  if (manquants.length) {
    console.warn(
      `[seed] ATTENTION departements introuvables (a ajouter dans departements.json) : ${[...new Set(manquants)].join(', ')}`,
    );
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error('[seed] erreur :', err);
    await prisma.$disconnect();
    process.exit(1);
  });
