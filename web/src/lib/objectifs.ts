import 'server-only';
// Objectifs annuels par cabinet, lus depuis config/cabinets.json (source de vérité,
// bundlé au build). Chiffres 2026 simulés pour l'instant (cf CLAUDE.md) — à remplacer
// par les vrais dès disponibles. Clé de rapprochement = code intermédiaire du cabinet.
import cabinetsConfig from '../../../config/cabinets.json';

type ObjBranche = { devis?: number; affaires_nouvelles?: number };
type CabConfig = { code: string; objectifs_annuels_2026?: Record<string, ObjBranche> };

const CABS = (cabinetsConfig as { cabinets: CabConfig[] }).cabinets;

export type ObjectifCabinet = {
  devis: number;
  affairesNouvelles: number;
  parBranche: Record<string, ObjBranche>;
};

/** Objectifs annuels cumulés d'un cabinet (par son code). null si inconnu. */
export function objectifCabinet(code: string | null | undefined): ObjectifCabinet | null {
  if (!code) return null;
  const c = CABS.find((x) => x.code === code);
  if (!c?.objectifs_annuels_2026) return null;
  let devis = 0;
  let affairesNouvelles = 0;
  for (const o of Object.values(c.objectifs_annuels_2026)) {
    devis += o.devis ?? 0;
    affairesNouvelles += o.affaires_nouvelles ?? 0;
  }
  return { devis, affairesNouvelles, parBranche: c.objectifs_annuels_2026 };
}
