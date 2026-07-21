// Crée un compte « Responsable cabinet » par VILLE (idempotent).
// Le responsable est rattaché au 1er cabinet de sa ville et supervise, via la portée
// « par ville » (lib/hierarchie), les chargés de clientèle de tous les cabinets de la ville.
// Lancer : node --env-file=.env scripts/seed-responsables-cabinet.mjs
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function slug(s) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function main() {
  const tenant = await prisma.client.findFirst({ where: { codeUnique: 'PILOTE' } });
  if (!tenant) throw new Error('Tenant PILOTE introuvable');

  const cabinets = await prisma.cabinet.findMany({
    where: { tenantId: tenant.id },
    orderBy: [{ ville: 'asc' }, { nom: 'asc' }],
    select: { id: true, nom: true, ville: true },
  });

  // Regroupe par ville, garde le 1er cabinet comme cabinet de rattachement.
  const parVille = new Map();
  for (const c of cabinets) {
    const v = c.ville ?? 'Sans ville';
    if (!parVille.has(v)) parVille.set(v, c);
  }

  let crees = 0;
  let existants = 0;
  for (const [ville, cab] of parVille.entries()) {
    const email = `responsable.${slug(ville)}@pilote.local`;
    const nom = `Responsable Cabinet ${ville}`;
    const deja = await prisma.user.findFirst({ where: { tenantId: tenant.id, email } });
    if (deja) {
      // Met à jour le rattachement/rôle au cas où.
      await prisma.user.update({
        where: { id: deja.id },
        data: { role: 'responsable_cabinet', cabinetId: cab.id, nom, actif: true },
      });
      existants++;
      continue;
    }
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email,
        nom,
        role: 'responsable_cabinet',
        cabinetId: cab.id,
        actif: true,
      },
    });
    crees++;
    console.log(`  + ${nom}  (cabinet ${cab.nom})`);
  }

  console.log(`\nResponsables cabinet : ${crees} créé(s), ${existants} mis à jour. ${parVille.size} ville(s).`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
