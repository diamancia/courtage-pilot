import 'server-only';
import { prisma } from '@/lib/prisma';
import { BRANCHES } from '@/lib/products';

// Helpers « Ventes croisées » (cross-sell).
// Un client signé = un Lead au statut « réalisé » (nom + produit + prime = montantPotentiel).
// L'admin fixe un SEUIL de prime : au-dessus, le client devient éligible et l'appli
// propose au chargé de clientèle les produits complémentaires qu'il ne détient pas encore.

export const PRODUIT_LABEL: Record<string, string> = Object.fromEntries(
  BRANCHES.flatMap((b) => b.produits.map((p) => [p.code, p.label])),
);

// Produits complémentaires proposés par défaut (l'admin peut changer la liste).
export const PRODUITS_CROSS_SELL_DEFAUT = ['maladie', 'mrh', 'mrp', 'epargne_retraite'];

export const STATUT_VC_BADGE: Record<string, { label: string; cls: string }> = {
  proposee: { label: 'Proposée', cls: 'neutral' },
  en_cours: { label: 'En cours', cls: 'warn' },
  concretisee: { label: 'Concrétisée', cls: 'ok' },
  abandonnee: { label: 'Abandonnée', cls: 'danger' },
};

export type Reglage = { seuilPrime: number; produits: string[]; actif: boolean };

/** Lit le réglage du tenant, en le créant avec les valeurs par défaut s'il n'existe pas. */
export async function getReglage(tenantId: string): Promise<Reglage> {
  const r = await prisma.reglageVenteCroisee.upsert({
    where: { tenantId },
    update: {},
    create: { tenantId, seuilPrime: 6000, produits: PRODUITS_CROSS_SELL_DEFAUT, actif: true },
    select: { seuilPrime: true, produits: true, actif: true },
  });
  return r;
}

export type ClientEligible = {
  nom: string;
  ref: string; // leadId de référence (le plus récent)
  primeTotale: number;
  produitsDetenus: string[];
  suggestions: string[]; // produits complémentaires à proposer
};

/**
 * Calcule les clients éligibles d'un cabinet : clients signés (leads réalisés) regroupés
 * par nom, dont la prime cumulée ≥ seuil, avec les produits complémentaires manquants.
 * Exclut les couples (client, produit) qui ont déjà une opportunité ouverte.
 */
export async function clientsEligibles(
  tenantId: string,
  cabinetId: string,
  reglage: Reglage,
): Promise<ClientEligible[]> {
  if (!reglage.actif) return [];

  const [leads, dejaProposees] = await Promise.all([
    prisma.lead.findMany({
      where: { tenantId, cabinetId, statut: 'realise' },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, nom: true, produitVise: true, montantPotentiel: true },
    }),
    prisma.venteCroisee.findMany({
      where: { tenantId, cabinetId, statut: { in: ['proposee', 'en_cours'] } },
      select: { clientNom: true, produitPropose: true },
    }),
  ]);

  // Regroupe les leads par nom de client (normalisé).
  const parClient = new Map<
    string,
    { nom: string; ref: string; primeTotale: number; produits: Set<string> }
  >();
  for (const l of leads) {
    const cle = l.nom.trim().toLowerCase();
    const cur = parClient.get(cle) ?? { nom: l.nom.trim(), ref: l.id, primeTotale: 0, produits: new Set<string>() };
    cur.primeTotale += l.montantPotentiel ?? 0;
    if (l.produitVise) cur.produits.add(l.produitVise);
    parClient.set(cle, cur);
  }

  // Couples déjà proposés (client normalisé + produit) → à exclure des suggestions.
  const exclus = new Set(dejaProposees.map((d) => `${d.clientNom.trim().toLowerCase()}::${d.produitPropose}`));

  const resultat: ClientEligible[] = [];
  for (const c of parClient.values()) {
    if (c.primeTotale < reglage.seuilPrime) continue;
    const suggestions = reglage.produits.filter(
      (p) => !c.produits.has(p) && !exclus.has(`${c.nom.trim().toLowerCase()}::${p}`),
    );
    if (suggestions.length === 0) continue;
    resultat.push({
      nom: c.nom,
      ref: c.ref,
      primeTotale: Math.round(c.primeTotale),
      produitsDetenus: [...c.produits],
      suggestions,
    });
  }
  return resultat.sort((a, b) => b.primeTotale - a.primeTotale);
}
