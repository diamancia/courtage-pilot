// Remplissage de la nouvelle base : 10 cabinets (config/cabinets.json) + 6 comptes
// nominatifs (modèle 6 rôles) + listes déroulantes (sources de leads, campagnes).
// Idempotent : relançable sans créer de doublons.
//   node --env-file=.env scripts/seed-nouvelle-base.mjs

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';

const prisma = new PrismaClient();

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function main() {
  const tenant = await prisma.client.findUnique({ where: { codeUnique: 'PILOTE' } });
  if (!tenant) throw new Error('Tenant PILOTE introuvable — lance d\'abord npm run prisma:seed');
  const tenantId = tenant.id;

  // --- 1) Cabinets depuis config/cabinets.json ---
  const cfg = JSON.parse(readFileSync('../config/cabinets.json', 'utf8')).cabinets;
  for (const c of cfg) {
    await prisma.cabinet.upsert({
      where: { tenantId_code: { tenantId, code: c.code } },
      update: { nom: c.nom, type: c.type, ville: c.ville, email: c.email ?? null, telephone: c.telephone ?? null, segment: c.segment ?? null, branchesActives: c.branches_actives ?? [] },
      create: { tenantId, code: c.code, nom: c.nom, type: c.type, ville: c.ville, email: c.email ?? null, telephone: c.telephone ?? null, segment: c.segment ?? null, branchesActives: c.branches_actives ?? [] },
    });
  }
  const cabinets = await prisma.cabinet.findMany({ where: { tenantId } });
  const cabParVille = (v) => cabinets.find((c) => c.ville === v);
  console.log(`Cabinets : ${cabinets.length}`);

  // --- 2) Comptes nominatifs (6 rôles) ---
  const comptes = [
    { nom: 'Admin Réseau', role: 'admin', ville: null },
    { nom: 'Directeur Commercial', role: 'directeur_commercial', ville: null },
    { nom: 'Responsable Réseau', role: 'responsable_reseau', ville: null },
    { nom: 'Animateur Commercial', role: 'animateur_commercial', ville: null },
    { nom: 'Chargé clientèle Rabat', role: 'charge_clientele', ville: 'Rabat' },
    { nom: 'Chargé clientèle Tanger', role: 'charge_clientele', ville: 'Tanger' },
  ];
  for (const u of comptes) {
    const email = `${slug(u.nom)}@pilote.local`;
    const cabinetId = u.ville ? (cabParVille(u.ville)?.id ?? null) : null;
    await prisma.user.upsert({
      where: { tenantId_email: { tenantId, email } },
      update: { nom: u.nom, role: u.role, cabinetId, actif: true },
      create: { tenantId, email, nom: u.nom, role: u.role, cabinetId, actif: true },
    });
    console.log(`Compte : ${u.nom.padEnd(24)} (${u.role})${u.ville ? ' → ' + u.ville : ''}`);
  }

  // --- 3) Listes déroulantes configurables ---
  const listes = {
    source_lead: [
      ['recommandation_client', 'Recommandation client'], ['constat_amiable', 'Constat amiable'],
      ['bdd_diverse', 'BDD diverse'], ['synergie', 'Synergie'], ['instagram', 'Instagram'],
      ['linkedin', 'LinkedIn'], ['prospection_terrain', 'Prospection terrain'],
      ['groupe_afma', 'Groupe AFMA'], ['archives_cotations', 'Archives cotations'], ['autre', 'Autre'],
    ],
    campagne: [
      ['challenge_auto', 'Challenge AUTO'], ['risques_divers', 'Risques divers'],
      ['capitalisation', 'Capitalisation'], ['autre', 'Autre'],
    ],
  };
  for (const [liste, valeurs] of Object.entries(listes)) {
    let ordre = 0;
    for (const [valeur, label] of valeurs) {
      await prisma.optionListe.upsert({
        where: { tenantId_liste_valeur: { tenantId, liste, valeur } },
        update: { label, actif: true },
        create: { tenantId, liste, valeur, label, ordre: ordre++, actif: true, creePar: 'seed' },
      });
    }
    console.log(`Liste ${liste} : ${valeurs.length} options`);
  }

  console.log('\n✅ Nouvelle base remplie.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
