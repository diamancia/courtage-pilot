// Historique FICTIF RÉDUIT (2026-07-19) : le minimum pour voir chaque alerte et
// chaque courbe s'allumer. Toutes les lignes portent campagne='historique_demo'
// → purge en un coup :  node --env-file=.env scripts/seed-historique-demo.mjs --purge
// Création :            node --env-file=.env scripts/seed-historique-demo.mjs
//
// Contenu :
//  - PRODUCTION (type souscription) : 10 cabinets, 1 affaire/mois, 2025 + 2026,
//    profils variés → 2 baisses qui déclenchent les 2 niveaux d'alerte.
//  - APPORT (type apport) : quelques affaires au nom des Chargés Rabat + Tanger
//    → remplit les commissions côté cabinet (courbe, camembert, jauge).

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TAG = 'historique_demo';
const PRODUITS = ['auto_mono', 'flotte_auto', 'mrp', 'maladie']; // 4 → camemberts variés

// Multiplicateur 2026 (base 2025 = 1.0). <1 = baisse (déclenche un signal).
const PROFILS = {
  'Zekri Narjis': { base: 15000, mult: 0.60 },   // Rabat  : -40% → alerte DIRECTEUR
  'Karim Chekrouni': { base: 11000, mult: 0.86 }, // Oujda  : -14% → alerte RESPONSABLE RÉSEAU
  'Mohamed Suaaidi': { base: 16000, mult: 1.25 }, // Tanger : +25% (croissance, pas d'alerte)
  'Tarik El Kadiri': { base: 14000, mult: 1.10 },
  'Mohamed Nazih': { base: 12000, mult: 1.15 },
  'Faouzi Ezarragui': { base: 15000, mult: 1.05 },
  'Soukaina Jabar': { base: 13000, mult: 1.08 },
  'Salim Semlali': { base: 10000, mult: 1.18 },
  'Diae Amouri': { base: 9000, mult: 1.12 },
  'Mountassil Dira': { base: 8000, mult: 0.95 },
};

function rnd(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

async function creerAffaire(data) {
  await prisma.affaire.create({ data: { campagne: TAG, statut: 'clos', ...data } });
}

async function main() {
  const purge = process.argv.includes('--purge');
  const tenant = await prisma.client.findUnique({ where: { codeUnique: 'PILOTE' } });
  if (!tenant) throw new Error('Tenant PILOTE introuvable');
  const tenantId = tenant.id;

  if (purge) {
    const r = await prisma.affaire.deleteMany({ where: { tenantId, campagne: TAG } });
    const t = await prisma.tache.deleteMany({ where: { tenantId, type: 'auto' } });
    console.log(`Purge : ${r.count} affaires fictives + ${t.count} tâches auto supprimées.`);
    return;
  }

  if ((await prisma.affaire.count({ where: { tenantId, campagne: TAG } })) > 0) {
    console.log("Historique fictif déjà présent. Lance avec --purge d'abord pour recréer.");
    return;
  }

  const cabinets = await prisma.cabinet.findMany({ where: { tenantId } });
  const now = new Date();
  const annee = now.getFullYear();
  const moisCourant = now.getMonth(); // 0-index ; on remplit jusqu'au mois précédent inclus
  let nbProd = 0;

  // --- PRODUCTION : 1 affaire / mois / cabinet ---
  for (const cab of cabinets) {
    const profil = PROFILS[cab.nom] ?? { base: 10000, mult: 1.0 };
    const graine = [...cab.nom].reduce((s, c) => s + c.charCodeAt(0), 11);
    for (const [an, mult, maxMois] of [
      [annee - 1, 1.0, 12],
      [annee, profil.mult, moisCourant + 1],
    ]) {
      const alea = rnd(graine); // même graine les 2 ans → rythme comparable
      for (let mois = 0; mois < maxMois; mois++) {
        const p = alea();
        const prime = Math.round(profil.base * mult * (0.9 + p * 0.2));
        let jour = 10;
        if (an === annee && mois === moisCourant) jour = Math.max(1, now.getDate() - 1);
        await creerAffaire({
          tenantId,
          cabinetId: cab.id,
          type: 'souscription',
          sousType: PRODUITS[mois % PRODUITS.length],
          prime,
          createdAt: new Date(an, mois, jour, 10),
        });
        nbProd++;
      }
    }
  }

  // --- APPORT : commissions au nom des Chargés Rabat + Tanger (année en cours) ---
  let nbApport = 0;
  for (const ville of ['Rabat', 'Tanger']) {
    const cab = cabinets.find((c) => c.ville === ville);
    if (!cab) continue;
    const chargé = await prisma.user.findFirst({
      where: { tenantId, actif: true, role: 'charge_clientele', cabinetId: cab.id },
    });
    if (!chargé) continue;
    for (let mois = 0; mois <= moisCourant; mois++) {
      const jour = an2Jour(annee, mois, now);
      await creerAffaire({
        tenantId,
        cabinetId: cab.id,
        type: 'apport',
        apporteurId: chargé.id,
        sousType: PRODUITS[mois % PRODUITS.length],
        prime: 1600 + ((mois * 137) % 1000), // 1600–2600, varié mais modeste
        createdAt: new Date(annee, mois, jour, 11),
      });
      nbApport++;
    }
    console.log(`Apport : ${nbApport} affaires cumulées (dernier : ${chargé.nom})`);
  }

  console.log(`\n✅ ${nbProd} affaires de production + ${nbApport} affaires d'apport créées (campagne='${TAG}').`);
}

function an2Jour(annee, mois, now) {
  if (mois === now.getMonth()) return Math.max(1, now.getDate() - 1);
  return 15;
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
