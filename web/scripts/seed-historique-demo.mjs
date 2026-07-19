// Historique FICTIF d'affaires (demandé par le porteur, 2026-07-19) pour alimenter
// les signaux (baisse de CA vs N-1), le TRO et la croissance — en attendant les vrais chiffres.
// Chaque ligne est marquée campagne='historique_demo' → suppression en un coup :
//   node --env-file=.env scripts/seed-historique-demo.mjs --purge
// Création :
//   node --env-file=.env scripts/seed-historique-demo.mjs

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TAG = 'historique_demo';

// Multiplicateur 2026 par cabinet (base 2025 = 1.0) : <1 = baisse (déclenche un signal).
const PROFILS = {
  'Zekri Narjis': { base: 14000, mult: 0.72 }, // Rabat : forte baisse (-28%) → directeur
  'Karim Chekrouni': { base: 11000, mult: 0.86 }, // Oujda : baisse (-14%) → responsable réseau
  'Mountassil Dira': { base: 8000, mult: 1.1 },
  'Mohamed Suaaidi': { base: 18000, mult: 1.22 }, // Tanger : forte croissance
  'Tarik El Kadiri': { base: 15000, mult: 1.08 },
  'Mohamed Nazih': { base: 12000, mult: 1.15 },
  'Faouzi Ezarragui': { base: 16000, mult: 0.95 },
  'Soukaina Jabar': { base: 13000, mult: 1.05 },
  'Salim Semlali': { base: 10000, mult: 1.18 },
  'Diae Amouri': { base: 9000, mult: 1.12 },
};

const PRODUITS = ['auto_mono', 'flotte_auto', 'mrp', 'mrh', 'maladie', 'at', 'rc_entreprise', 'incendie'];

// Pseudo-aléatoire déterministe (répétable).
function rnd(seed) {
  let s = seed % 2147483647;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

async function main() {
  const purge = process.argv.includes('--purge');
  const tenant = await prisma.client.findUnique({ where: { codeUnique: 'PILOTE' } });
  if (!tenant) throw new Error('Tenant PILOTE introuvable');

  if (purge) {
    const r = await prisma.affaire.deleteMany({ where: { tenantId: tenant.id, campagne: TAG } });
    console.log(`Purge : ${r.count} affaires fictives supprimées.`);
    return;
  }

  const deja = await prisma.affaire.count({ where: { tenantId: tenant.id, campagne: TAG } });
  if (deja > 0) {
    console.log(`Historique fictif déjà présent (${deja} affaires). Rien à faire (— purge d'abord pour recréer).`);
    return;
  }

  const cabinets = await prisma.cabinet.findMany({ where: { tenantId: tenant.id } });
  const now = new Date();
  const annee = now.getFullYear();
  let total = 0;

  for (const cab of cabinets) {
    const profil = PROFILS[cab.nom] ?? { base: 10000, mult: 1.0 };
    const graine = [...cab.nom].reduce((s, c) => s + c.charCodeAt(0), 7);

    // 2025 : 12 mois complets · 2026 : jusqu'au mois courant.
    // MÊME graine pour les 2 années → même rythme, seule l'échelle (mult) change :
    // la variation N vs N-1 reflète fidèlement le profil voulu.
    for (const [an, mult, maxMois] of [
      [annee - 1, 1.0, 12],
      [annee, profil.mult, now.getMonth() + 1],
    ]) {
      const alea = rnd(graine);
      for (let mois = 0; mois < maxMois; mois++) {
        // 1 à 3 affaires / mois en base ; le profil (mult) joue aussi sur le NOMBRE
        // d'affaires (pas seulement la prime) → la croissance en nb varie aussi.
        const nbBase = 1 + Math.floor(alea() * 3);
        const nb = Math.max(1, Math.round(nbBase * mult));
        for (let i = 0; i < nb; i++) {
          const prime = Math.round(profil.base * mult * (0.6 + alea() * 0.8));
          let jour = 3 + Math.floor(alea() * 22);
          // Jamais de date FUTURE (mois en cours) : fausserait la comparaison N vs N-1.
          if (an === annee && mois === now.getMonth()) jour = Math.min(jour, Math.max(1, now.getDate() - 1));
          await prisma.affaire.create({
            data: {
              tenantId: tenant.id,
              cabinetId: cab.id,
              type: 'souscription',
              sousType: PRODUITS[Math.floor(alea() * PRODUITS.length)],
              prime,
              campagne: TAG,
              statut: 'clos',
              createdAt: new Date(an, mois, jour, 10),
            },
          });
          total++;
        }
      }
    }
    console.log(`${cab.nom} : base ${profil.base} DH/mois, 2026 ×${profil.mult}`);
  }
  console.log(`\nTotal : ${total} affaires fictives créées (campagne='${TAG}').`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
