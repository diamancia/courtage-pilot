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
  let destOk = 0;
  for (const d of departements) {
    const dept = await prisma.departement.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: d.code } },
      update: { nom: d.nom },
      create: { tenantId: tenant.id, code: d.code, nom: d.nom },
    });
    deptByNorm.set(norm(d.nom), dept.id);

    // Destinataire par defaut du service (pilote : email @pilote.test non delivrable).
    // A remplacer par les vrais noms/emails du repertoire des que dispo.
    const email = `${d.code.toLowerCase()}@pilote.test`;
    const existant = await prisma.destinataire.findFirst({
      where: { tenantId: tenant.id, departementId: dept.id, email },
    });
    if (!existant) {
      await prisma.destinataire.create({
        data: { tenantId: tenant.id, departementId: dept.id, nom: `Responsable ${d.nom}`, email },
      });
      destOk++;
    }
  }
  console.log(`[seed] ${departements.length} departements upsertes, ${destOk} destinataires crees`);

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

  // 4. Compagnies partenaires + contacts par service metier (pilote : emails non delivrables).
  //    A remplacer par les vrais contacts (noms/emails/tel) fournis par le porteur.
  const COMPAGNIES: { code: string; nom: string }[] = [
    { code: 'AXA', nom: 'AXA Assurance Maroc' },
    { code: 'RMA', nom: 'RMA Watanya' },
    { code: 'SANLAM', nom: 'Sanlam Maroc' },
    { code: 'SANAD', nom: 'Sanad' },
    { code: 'ATLANTA', nom: 'Atlanta Assurances' },
    { code: 'WAFA', nom: 'Wafa Assurance' },
    { code: 'MATU', nom: 'MATU' },
    { code: 'MAMDA', nom: 'MAMDA' },
    { code: 'AUTRES', nom: 'Autres compagnies' },
  ];
  const servicesMetier = departements.filter((d) => d.categorie === 'metier');
  let compOk = 0;
  let contactOk = 0;
  for (const c of COMPAGNIES) {
    const compagnie = await prisma.compagnie.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: c.code } },
      update: { nom: c.nom },
      create: { tenantId: tenant.id, code: c.code, nom: c.nom },
    });
    compOk++;
    for (const s of servicesMetier) {
      const email = `${s.code.toLowerCase()}@${c.code.toLowerCase()}.pilote.test`;
      const exist = await prisma.contactCompagnie.findFirst({
        where: { tenantId: tenant.id, compagnieId: compagnie.id, serviceCode: s.code, email },
      });
      if (!exist) {
        await prisma.contactCompagnie.create({
          data: {
            tenantId: tenant.id,
            compagnieId: compagnie.id,
            serviceCode: s.code,
            serviceNom: s.nom,
            nom: `Gestionnaire ${c.code} · ${s.nom}`,
            email,
            fonction: s.nom,
          },
        });
        contactOk++;
      }
    }
  }
  console.log(`[seed] ${compOk} compagnies upsertees, ${contactOk} contacts crees`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error('[seed] erreur :', err);
    await prisma.$disconnect();
    process.exit(1);
  });
