import 'server-only';
import { prisma } from './prisma';

// Moteur de signaux : compare le CA de l'année en cours (1er janv → aujourd'hui)
// à la MÊME période de l'an dernier, cabinet par cabinet. Une baisse au-delà du
// seuil déclenche une tâche AUTOMATIQUE « entretien à programmer » au bon niveau :
//   baisse ≥ SEUIL_FORTE  → Directeur commercial
//   baisse ≥ SEUIL_BAISSE → Responsable réseau
// (Seuils simples pour le pilote — à rendre configurables par tenant ensuite.)

export const SEUIL_BAISSE_PCT = 10;
export const SEUIL_FORTE_PCT = 20;

export type Signal = {
  cabinetId: string;
  cabinetNom: string;
  caN: number;
  caN1: number;
  pct: number; // variation (négatif = baisse)
  niveau: 'directeur_commercial' | 'responsable_reseau';
};

export async function detecterSignaux(tenantId: string): Promise<Signal[]> {
  // Comparaison sur MOIS COMPLETS (janvier → fin du dernier mois entier, N et N-1) :
  // évite le bruit du mois en cours (à moitié écoulé) qui fausserait la variation.
  const now = new Date();
  const debutN = new Date(now.getFullYear(), 0, 1);
  const finN = new Date(now.getFullYear(), now.getMonth(), 1);
  const debutN1 = new Date(now.getFullYear() - 1, 0, 1);
  const finN1 = new Date(now.getFullYear() - 1, now.getMonth(), 1);

  const [affaires, cabinets] = await Promise.all([
    prisma.affaire.findMany({
      where: { tenantId, prime: { not: null }, createdAt: { gte: debutN1, lt: finN } },
      select: { cabinetId: true, prime: true, createdAt: true },
    }),
    prisma.cabinet.findMany({ where: { tenantId }, select: { id: true, nom: true } }),
  ]);

  const caN = new Map<string, number>();
  const caN1 = new Map<string, number>();
  for (const a of affaires) {
    if (a.createdAt >= debutN) {
      caN.set(a.cabinetId, (caN.get(a.cabinetId) ?? 0) + (a.prime ?? 0));
    } else if (a.createdAt < finN1) {
      caN1.set(a.cabinetId, (caN1.get(a.cabinetId) ?? 0) + (a.prime ?? 0));
    }
  }

  const signaux: Signal[] = [];
  for (const c of cabinets) {
    const n = caN.get(c.id) ?? 0;
    const n1 = caN1.get(c.id) ?? 0;
    if (n1 <= 0) continue; // pas de base de comparaison
    const pct = Math.round(((n - n1) / n1) * 1000) / 10;
    if (pct <= -SEUIL_BAISSE_PCT) {
      signaux.push({
        cabinetId: c.id,
        cabinetNom: c.nom,
        caN: n,
        caN1: n1,
        pct,
        niveau: pct <= -SEUIL_FORTE_PCT ? 'directeur_commercial' : 'responsable_reseau',
      });
    }
  }
  return signaux.sort((a, b) => a.pct - b.pct);
}

/**
 * Génère les tâches automatiques manquantes pour les signaux détectés
 * (idempotent : pas de doublon tant qu'une tâche auto ouverte existe pour le cabinet).
 * Retourne les signaux + le nombre de tâches créées.
 */
export async function genererTachesAuto(tenantId: string): Promise<{ signaux: Signal[]; creees: number }> {
  const signaux = await detecterSignaux(tenantId);
  let creees = 0;

  for (const s of signaux) {
    const deja = await prisma.tache.findFirst({
      where: {
        tenantId,
        cabinetId: s.cabinetId,
        type: 'auto',
        statut: { in: ['a_faire', 'en_cours'] },
      },
    });
    if (deja) continue;

    const cible = await prisma.user.findFirst({
      where: { tenantId, actif: true, role: s.niveau },
    });
    if (!cible) continue;

    await prisma.tache.create({
      data: {
        tenantId,
        titre: `Entretien à programmer — ${s.cabinetNom}`,
        description:
          'Chiffres en baisse : programmer un entretien avec le cabinet, convenir d’un plan d’actions correctives, puis clôturer avec compte-rendu.',
        type: 'auto',
        origine: `Baisse CA ${s.pct} % vs même période ${new Date().getFullYear() - 1} (${Math.round(s.caN).toLocaleString('fr-FR')} DH contre ${Math.round(s.caN1).toLocaleString('fr-FR')} DH)`,
        categorie: 'entretien',
        priorite: s.pct <= -SEUIL_FORTE_PCT ? 'haute' : 'normale',
        echeance: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        assigneAId: cible.id,
        cabinetId: s.cabinetId,
      },
    });
    creees++;
  }
  return { signaux, creees };
}
