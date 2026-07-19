import 'server-only';
import { prisma } from '@/lib/prisma';

// Listes de valeurs configurables (dropdowns éditables). Table générique OptionListe :
// une « liste » = un ensemble d'options (ex: 'source_lead'). Réutilisable pour d'autres champs.

export type Option = { valeur: string; label: string };

/** Clés de listes connues (pour éviter les fautes de frappe côté appel). */
export const LISTE = {
  sourceLead: 'source_lead',
} as const;

/** Options actives d'une liste, triées. */
export async function getOptions(tenantId: string, liste: string): Promise<Option[]> {
  const rows = await prisma.optionListe.findMany({
    where: { tenantId, liste, actif: true },
    orderBy: [{ ordre: 'asc' }, { label: 'asc' }],
    select: { valeur: true, label: true },
  });
  return rows;
}

/** Transforme un libellé libre en code : minuscules, sans accents, _ à la place des espaces. */
export function versCode(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // enlève les accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

/**
 * Ajoute une option à une liste (idempotent sur (tenant, liste, valeur)).
 * Renvoie le code créé, ou null si le libellé est vide.
 */
export async function ajouterOption(
  tenantId: string,
  liste: string,
  label: string,
  creePar: string,
): Promise<string | null> {
  const propre = label.trim();
  if (!propre) return null;
  const valeur = versCode(propre);
  if (!valeur) return null;
  // Placer la nouvelle option en fin de liste.
  const max = await prisma.optionListe.aggregate({ where: { tenantId, liste }, _max: { ordre: true } });
  await prisma.optionListe.upsert({
    where: { tenantId_liste_valeur: { tenantId, liste, valeur } },
    update: { label: propre, actif: true },
    create: { tenantId, liste, valeur, label: propre, ordre: (max._max.ordre ?? 0) + 1, actif: true, creePar },
  });
  return valeur;
}
