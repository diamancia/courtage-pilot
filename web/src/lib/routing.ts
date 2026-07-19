import 'server-only';
import { prisma } from './prisma';
import { PRODUIT_TO_BRANCHE } from './products';

export type RoutageResolu = {
  departementNom: string | null;
  departementCode: string | null;
  departementId: string | null;
  delaiCibleJours: number | null;
  destinataireNom: string | null;
  destinataireEmail: string | null;
  /** 'interne' = service du réseau ; 'compagnie' = contact externe d'une compagnie. */
  source: 'interne' | 'compagnie';
  compagnieNom: string | null;
  /** true si aucune règle de routage trouvée. */
  introuvable: boolean;
};

// Résout (type, sousType[, compagnie]) -> service + destinataire.
// - Interne : règle produit>branche>defaut -> Departement -> 1er Destinataire actif.
// - Compagnie : si compagnieId fourni, on cherche le contact de CETTE compagnie pour
//   le même service (serviceCode = code du département) ; s'il existe, il PRIME.
export async function resoudreRoutage(
  tenantId: string,
  type: string,
  sousType: string | null,
  compagnieId?: string | null,
): Promise<RoutageResolu> {
  const branche = sousType ? PRODUIT_TO_BRANCHE[sousType] : null;
  const ordered = [...new Set([sousType, branche, 'defaut'].filter(Boolean) as string[])];

  const rules = await prisma.routingRule.findMany({
    where: { tenantId, type, sousType: { in: ordered }, actif: true },
    include: { departement: { include: { destinataires: { where: { actif: true }, take: 1 } } } },
  });
  const rule = ordered.map((st) => rules.find((r) => r.sousType === st)).find(Boolean) ?? null;

  if (!rule) {
    return {
      departementNom: null,
      departementCode: null,
      departementId: null,
      delaiCibleJours: null,
      destinataireNom: null,
      destinataireEmail: null,
      source: 'interne',
      compagnieNom: null,
      introuvable: true,
    };
  }

  const dep = rule.departement;
  const interne = dep.destinataires[0] ?? null;

  // Contact compagnie (externe) si une compagnie est sélectionnée.
  if (compagnieId) {
    const compagnie = await prisma.compagnie.findFirst({
      where: { id: compagnieId, tenantId },
      include: {
        contacts: { where: { serviceCode: dep.code, actif: true }, take: 1 },
      },
    });
    const contact = compagnie?.contacts[0] ?? null;
    if (compagnie && contact) {
      return {
        departementNom: dep.nom,
        departementCode: dep.code,
        departementId: dep.id,
        delaiCibleJours: rule.delaiCibleJours,
        destinataireNom: contact.nom,
        destinataireEmail: contact.email,
        source: 'compagnie',
        compagnieNom: compagnie.nom,
        introuvable: false,
      };
    }
    // Compagnie choisie mais pas de contact pour ce service : on retombe en interne.
  }

  return {
    departementNom: dep.nom,
    departementCode: dep.code,
    departementId: dep.id,
    delaiCibleJours: rule.delaiCibleJours,
    destinataireNom: interne?.nom ?? null,
    destinataireEmail: interne?.email ?? null,
    source: 'interne',
    compagnieNom: null,
    introuvable: false,
  };
}
