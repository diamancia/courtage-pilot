import 'server-only';
import { prisma } from './prisma';
import { objectifCabinet } from './objectifs';

// Indicateurs de tête (« un coup d'œil sur ses chiffres ») partagés par l'accueil
// cabinet (scope = un cabinet) et l'accueil réseau (scope = tout le réseau) :
//   - CA du mois (Σ prime des affaires du mois courant)
//   - TRO (affaires nouvelles réalisées cette année ÷ objectif annuel)
//   - Croissance du nombre d'affaires vs l'an dernier (delta + %)

export type IndicateursCles = {
  caMois: number;
  troPct: number | null;
  troReal: number;
  troObj: number;
  nbAnnee: number;
  nbAnneePrec: number;
  croissanceNb: number;
  croissancePct: number | null;
};

export async function indicateursCles(
  tenantId: string,
  opts: { cabinetId?: string; code?: string | null } = {},
): Promise<IndicateursCles> {
  const now = new Date();
  const anneePrecDebut = new Date(now.getFullYear() - 1, 0, 1);
  const moisDebut = new Date(now.getFullYear(), now.getMonth(), 1);
  // Croissance comparée sur MOIS COMPLETS (janv → fin du dernier mois entier, N et N-1)
  // pour ne pas comparer un mois à moitié écoulé à un mois complet de l'an dernier.
  const finComparableN1 = new Date(now.getFullYear() - 1, now.getMonth(), 1);

  const affaires = await prisma.affaire.findMany({
    where: {
      tenantId,
      createdAt: { gte: anneePrecDebut },
      ...(opts.cabinetId ? { cabinetId: opts.cabinetId } : {}),
    },
    select: { prime: true, sousType: true, createdAt: true },
  });

  let caMois = 0;
  let nbAnnee = 0; // année en cours complète à date (sert au TRO)
  let nbComparableN = 0; // mois complets année en cours (sert à la croissance)
  let nbAnneePrec = 0; // mois complets an dernier
  for (const a of affaires) {
    const y = a.createdAt.getFullYear();
    if (y === now.getFullYear()) {
      nbAnnee += 1;
      if (a.createdAt >= moisDebut) caMois += a.prime ?? 0;
      else nbComparableN += 1;
    } else if (y === now.getFullYear() - 1 && a.createdAt < finComparableN1) {
      nbAnneePrec += 1;
    }
  }

  // TRO : réalisé (affaires nouvelles de l'année) ÷ objectif annuel cumulé.
  let troObj = 0;
  if (opts.cabinetId) {
    const obj = objectifCabinet(opts.code);
    if (obj) troObj = obj.affairesNouvelles;
  } else {
    const cabinets = await prisma.cabinet.findMany({ where: { tenantId }, select: { code: true } });
    for (const c of cabinets) {
      const o = objectifCabinet(c.code);
      if (o) troObj += o.affairesNouvelles;
    }
  }
  const troReal = nbAnnee;
  const troPct = troObj > 0 ? Math.round((troReal / troObj) * 1000) / 10 : null;

  const croissanceNb = nbComparableN - nbAnneePrec;
  const croissancePct =
    nbAnneePrec > 0 ? Math.round(((nbComparableN - nbAnneePrec) / nbAnneePrec) * 1000) / 10 : null;

  return { caMois, troPct, troReal, troObj, nbAnnee: nbComparableN, nbAnneePrec, croissanceNb, croissancePct };
}
