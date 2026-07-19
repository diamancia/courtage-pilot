import 'server-only';
import { prisma } from './prisma';
import { PRODUIT_TO_BRANCHE, BRANCHES } from './products';

const BRANCHE_LABEL: Record<string, string> = Object.fromEntries(BRANCHES.map((b) => [b.key, b.label]));
const TYPE_LABEL: Record<string, string> = {
  souscription: 'Souscription',
  sinistre: 'Sinistre',
  reclamation: 'Réclamation',
};

function brancheDe(produit: string | null): string {
  if (!produit) return 'autre';
  return PRODUIT_TO_BRANCHE[produit] ?? 'autre';
}

/** Agrégats du tableau de bord réseau (animateur / responsable réseau). */
export async function getDashboard(tenantId: string) {
  const [affaires, leads, conversions, cabinets, reclamTotal, reclamResolues] = await Promise.all([
    prisma.affaire.findMany({ where: { tenantId }, select: { type: true, sousType: true, cabinetId: true, statut: true } }),
    prisma.lead.findMany({ where: { tenantId }, select: { statut: true, produitVise: true, montantPotentiel: true, typeClient: true } }),
    prisma.conversion.findMany({ where: { tenantId }, select: { produit: true, typeVente: true, montantPrime: true } }),
    prisma.cabinet.findMany({ where: { tenantId }, select: { id: true, nom: true } }),
    prisma.emailTraite.count({ where: { tenantId, typeClassifie: 'reclamation' } }),
    prisma.emailTraite.count({ where: { tenantId, typeClassifie: 'reclamation', statutDemande: 'finalise' } }),
  ]);

  const cabNom = new Map(cabinets.map((c) => [c.id, c.nom]));

  // KPI
  const opportunitesPipe = leads.filter((l) => l.statut === 'dans_le_pipe' || l.statut === 'en_negociation').length;
  const leadsRealises = leads.filter((l) => l.statut === 'realise').length;
  const caRealise = conversions.reduce((s, c) => s + (c.montantPrime ?? 0), 0);

  // Affaires par type
  const parType = new Map<string, number>();
  for (const a of affaires) parType.set(a.type, (parType.get(a.type) ?? 0) + 1);
  const affairesParType = [...parType.entries()].map(([type, value]) => ({ label: TYPE_LABEL[type] ?? type, value }));

  // Affaires par cabinet (comparaison)
  const parCab = new Map<string, number>();
  for (const a of affaires) if (a.cabinetId) parCab.set(a.cabinetId, (parCab.get(a.cabinetId) ?? 0) + 1);
  const affairesParCabinet = [...parCab.entries()]
    .map(([id, value]) => ({ label: cabNom.get(id) ?? '—', value }))
    .sort((a, b) => b.value - a.value);

  // CA par filière (branche) — depuis les conversions
  const caParBranche = new Map<string, number>();
  for (const c of conversions) {
    const b = brancheDe(c.produit);
    caParBranche.set(b, (caParBranche.get(b) ?? 0) + (c.montantPrime ?? 0));
  }
  const caFiliere = [...caParBranche.entries()]
    .map(([b, value]) => ({ label: BRANCHE_LABEL[b] ?? b, value }))
    .sort((a, b) => b.value - a.value);

  // CA par section (nouveau client = prospect, cross-sell = client existant)
  let caProspect = 0;
  let caExistant = 0;
  for (const c of conversions) {
    if (c.typeVente === 'cross_sell') caExistant += c.montantPrime ?? 0;
    else caProspect += c.montantPrime ?? 0;
  }
  const caSection = [
    { label: 'Prospects (nouveaux)', value: caProspect },
    { label: 'Clients existants', value: caExistant },
  ];

  // Pipeline leads par statut
  const parStatut = new Map<string, number>();
  for (const l of leads) parStatut.set(l.statut, (parStatut.get(l.statut) ?? 0) + 1);
  const leadsParStatut = [
    { label: 'Dans le pipe', value: parStatut.get('dans_le_pipe') ?? 0 },
    { label: 'En négociation', value: parStatut.get('en_negociation') ?? 0 },
    { label: 'Réalisés', value: parStatut.get('realise') ?? 0 },
    { label: 'Perdus', value: parStatut.get('perdu') ?? 0 },
  ];

  return {
    kpi: {
      affairesTotal: affaires.length,
      opportunitesPipe,
      leadsRealises,
      reclamTotal,
      reclamResolues,
      caRealise,
    },
    affairesParType,
    affairesParCabinet,
    caFiliere,
    caSection,
    leadsParStatut,
  };
}
