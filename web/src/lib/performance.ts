import 'server-only';
import { prisma } from './prisma';
import { BRANCHES, PRODUIT_TO_BRANCHE } from './products';
import { objectifCabinet } from './objectifs';

// Classement de performance des cabinets par filière, produit, évolution ou TRO.
// « Performance » = CA réalisé (Σ prime des affaires) sur les filières INCLUSES.
// Les réglages (filières incluses, campagne) sont passés en paramètres (à la volée).

export const FILIERES = BRANCHES.map((b) => ({ key: b.key, label: b.label }));
export const FILIERE_KEYS = FILIERES.map((f) => f.key);
export const FILIERE_LABEL: Record<string, string> = Object.fromEntries(FILIERES.map((f) => [f.key, f.label]));
export const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);

// Rapprochement des 9 filières fines avec les 3 grands groupes des objectifs
// (config/cabinets.json : auto / dommage / personne) — nécessaire pour le TRO.
export const MACRO_DE_BRANCHE: Record<string, 'auto' | 'dommage' | 'personne'> = {
  auto: 'auto',
  at: 'dommage',
  rc: 'dommage',
  risques_divers: 'dommage',
  incendie_rt: 'dommage',
  transport: 'dommage',
  constructions: 'dommage',
  sante: 'personne',
  vie_epargne: 'personne',
};

export type LigneCabinet = {
  cabinetId: string;
  nom: string;
  code: string | null;
  prime: number;
  nb: number;
  parBranche: Record<string, number>;
  parProduit: Record<string, number>;
  parMois: number[]; // 12 mois, prime (filières incluses)
  troReal: number;
  troObj: number;
  troPct: number | null;
};

export async function calculerPerformance(
  tenantId: string,
  opts: { filieres: string[]; campagne?: string; annee?: number; perimetre?: string[] },
): Promise<LigneCabinet[]> {
  const annee = opts.annee ?? new Date().getFullYear();
  const debut = new Date(annee, 0, 1);
  const fin = new Date(annee + 1, 0, 1);
  const inc = new Set(opts.filieres);
  // Dérogation de visibilité : restreint aux cabinets autorisés (vide = tous).
  const restr = opts.perimetre && opts.perimetre.length > 0 ? { in: opts.perimetre } : undefined;

  const [affaires, cabinets] = await Promise.all([
    prisma.affaire.findMany({
      where: {
        tenantId,
        prime: { not: null },
        createdAt: { gte: debut, lt: fin },
        ...(opts.campagne ? { campagne: opts.campagne } : {}),
        ...(restr ? { cabinetId: restr } : {}),
      },
      select: { cabinetId: true, sousType: true, prime: true, createdAt: true },
    }),
    prisma.cabinet.findMany({ where: { tenantId, ...(restr ? { id: restr } : {}) }, select: { id: true, nom: true, code: true } }),
  ]);

  const map = new Map<string, LigneCabinet>();
  for (const c of cabinets) {
    map.set(c.id, {
      cabinetId: c.id,
      nom: c.nom,
      code: c.code,
      prime: 0,
      nb: 0,
      parBranche: {},
      parProduit: {},
      parMois: Array(12).fill(0),
      troReal: 0,
      troObj: 0,
      troPct: null,
    });
  }

  // Compte des affaires nouvelles par macro-groupe (pour le TRO).
  const nbMacro = new Map<string, Record<string, number>>();
  const macroInclus = new Set<string>();
  for (const f of inc) {
    const m = MACRO_DE_BRANCHE[f];
    if (m) macroInclus.add(m);
  }

  for (const a of affaires) {
    const l = map.get(a.cabinetId);
    if (!l) continue;
    const br = a.sousType ? (PRODUIT_TO_BRANCHE[a.sousType] ?? 'autre') : 'autre';
    if (!inc.has(br)) continue; // filière exclue par l'utilisateur
    const p = a.prime ?? 0;
    l.prime += p;
    l.nb += 1;
    l.parBranche[br] = (l.parBranche[br] ?? 0) + p;
    const prod = a.sousType ?? 'autre';
    l.parProduit[prod] = (l.parProduit[prod] ?? 0) + p;
    l.parMois[a.createdAt.getMonth()] += p;
    const m = MACRO_DE_BRANCHE[br];
    if (m) {
      const rec = nbMacro.get(a.cabinetId) ?? {};
      rec[m] = (rec[m] ?? 0) + 1;
      nbMacro.set(a.cabinetId, rec);
    }
  }

  // TRO par cabinet : affaires nouvelles réalisées ÷ objectif (macro-groupes inclus).
  for (const l of map.values()) {
    const obj = objectifCabinet(l.code);
    if (!obj) continue;
    let real = 0;
    let cible = 0;
    for (const m of macroInclus) {
      real += nbMacro.get(l.cabinetId)?.[m] ?? 0;
      cible += obj.parBranche[m]?.affaires_nouvelles ?? 0;
    }
    l.troReal = real;
    l.troObj = cible;
    l.troPct = cible > 0 ? Math.round((real / cible) * 1000) / 10 : null;
  }

  return [...map.values()];
}
