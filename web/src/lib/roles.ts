// Modèle de rôles & capacités (client-safe, importable partout).
// Chaîne de supervision HIÉRARCHIQUE validée par le porteur (2026-07-20) :
//   charge_clientele → responsable_cabinet → responsable_reseau
//   → directeur_commercial → admin
// - Le responsable de cabinet est le N+1 du chargé de clientèle ; il est rattaché
//   à une VILLE et supervise les chargés des cabinets de sa ville (cf lib/hierarchie).
// - Chacun affecte des tâches au niveau juste en dessous ; directeur & admin → à tous.
// - L'ANIMATEUR COMMERCIAL est un superviseur FONCTIONNEL (transverse), PAS hiérarchique :
//   il booste les chiffres et récolte les remontées terrain, mais n'affecte pas de tâches
//   et ne reçoit pas de rapports hiérarchiques → il est HORS de la chaîne ci-dessus.
// - Administrateur : donne toutes les habilitations, suit le technique ET le commercial.

export type Role =
  | 'charge_clientele'
  | 'responsable_cabinet'
  | 'animateur_commercial'
  | 'responsable_reseau'
  | 'directeur_commercial'
  | 'admin';

export const ROLES: Role[] = [
  'charge_clientele',
  'responsable_cabinet',
  'animateur_commercial',
  'responsable_reseau',
  'directeur_commercial',
  'admin',
];

export const ROLE_LABELS: Record<Role, string> = {
  charge_clientele: 'Chargé de clientèle',
  responsable_cabinet: 'Responsable cabinet',
  animateur_commercial: 'Animateur commercial',
  responsable_reseau: 'Responsable réseau',
  directeur_commercial: 'Directeur commercial',
  admin: 'Administrateur',
};

export const ROLE_NIVEAU: Record<Role, number> = {
  charge_clientele: 1,
  responsable_cabinet: 2,
  animateur_commercial: 3,
  responsable_reseau: 4,
  directeur_commercial: 5,
  admin: 6,
};

// Capacités atomiques (ce que chaque écran/action exige).
export type Capability =
  | 'injecter' // saisir/qualifier un flux
  | 'leadsGerer' // créer/éditer des leads
  | 'leadsVoirTous' // voir les leads de tous les cabinets
  | 'voirCabinet' // voir toutes les données de son cabinet
  | 'tousCabinets' // vue réseau (tous cabinets)
  | 'validerEnvoi' // valider/envoyer les réponses
  | 'repertoire' // gérer le répertoire destinataires
  | 'dashboard' // tableaux de bord & graphes
  | 'derogations' // accorder des dérogations
  | 'gererListes' // ajouter/éditer les options des listes déroulantes configurables
  | 'commissions' // voir/fixer les parts de commission des apporteurs
  | 'habilitations' // déléguer un droit / approuver-refuser les demandes d'autorisation
  | 'admin'; // création de comptes, technique / environnement de test

// Matrice validée par le porteur (2026-07-14, étendue 2026-07-19 aux 6 rôles).
const CAPS: Record<Role, Capability[]> = {
  charge_clientele: ['injecter', 'leadsGerer', 'voirCabinet'],
  // Comme le chargé, + il supervise les chargés de son cabinet (tâches).
  responsable_cabinet: ['injecter', 'leadsGerer', 'voirCabinet'],
  animateur_commercial: ['tousCabinets', 'leadsVoirTous', 'dashboard'],
  responsable_reseau: ['tousCabinets', 'leadsVoirTous', 'dashboard', 'validerEnvoi', 'repertoire'],
  // Voit tout, supervise tout, délègue et valide — tout sauf la création de comptes.
  directeur_commercial: [
    'tousCabinets',
    'leadsVoirTous',
    'dashboard',
    'validerEnvoi',
    'repertoire',
    'commissions',
    'derogations',
    'gererListes',
    'habilitations',
  ],
  admin: [
    'injecter',
    'leadsGerer',
    'leadsVoirTous',
    'voirCabinet',
    'tousCabinets',
    'validerEnvoi',
    'repertoire',
    'dashboard',
    'derogations',
    'gererListes',
    'commissions',
    'habilitations',
    'admin',
  ],
};

export function can(role: Role, cap: Capability): boolean {
  return CAPS[role]?.includes(cap) ?? false;
}

/** Rôles qui travaillent DANS un cabinet (espace /cabinet). */
export function estRoleCabinet(role: Role): boolean {
  return role === 'charge_clientele' || role === 'responsable_cabinet' || role === 'admin';
}

/** Rôles qui supervisent le réseau (espace /direction). */
export function estRoleReseau(role: Role): boolean {
  return can(role, 'tousCabinets');
}

/** Page d'accueil selon le rôle. */
export function homePath(role: Role): string {
  if (estRoleReseau(role)) return '/direction';
  return '/cabinet/accueil';
}

// ---------------------------------------------------------------------------
// Chaîne de supervision HIÉRARCHIQUE (module Tâches & Rapports).
// L'animateur commercial n'y figure PAS (rôle fonctionnel transverse).
// ---------------------------------------------------------------------------

/** Ordre de supervision réelle, du bas vers le haut. Animateur exclu. */
export const CHAINE_HIERARCHIQUE: Role[] = [
  'charge_clientele',
  'responsable_cabinet',
  'responsable_reseau',
  'directeur_commercial',
  'admin',
];

/** Le rôle N+1 (supérieur direct) dans la chaîne. Null si sommet ou hors chaîne (animateur). */
export function superieurHierarchique(role: Role): Role | null {
  const i = CHAINE_HIERARCHIQUE.indexOf(role);
  if (i === -1) return null; // animateur : hors chaîne
  return CHAINE_HIERARCHIQUE[i + 1] ?? null;
}

/** Rôles auxquels `role` peut AFFECTER une tâche. */
export function rolesSubordonnes(role: Role): Role[] {
  // Admin & directeur : peuvent affecter à tout le monde (animateur inclus), sauf admin/eux-mêmes.
  if (role === 'admin') return ROLES.filter((r) => r !== 'admin');
  if (role === 'directeur_commercial') return ROLES.filter((r) => r !== 'admin' && r !== 'directeur_commercial');
  // Sinon : uniquement le niveau juste en dessous dans la chaîne (l'animateur n'a personne).
  const i = CHAINE_HIERARCHIQUE.indexOf(role);
  if (i <= 0) return []; // charge_clientele (0) ou animateur (-1) : aucun subordonné
  return [CHAINE_HIERARCHIQUE[i - 1]];
}

/** `sup` supervise-t-il (directement ou non) `sub` ? (lecture chaîne de rapports) */
export function supervise(sup: Role, sub: Role): boolean {
  if (sup === 'admin') return sub !== 'admin';
  if (sup === 'directeur_commercial') return sub !== 'admin' && sub !== 'directeur_commercial';
  const iSup = CHAINE_HIERARCHIQUE.indexOf(sup);
  const iSub = CHAINE_HIERARCHIQUE.indexOf(sub);
  if (iSup <= 0 || iSub === -1) return false; // animateur ne supervise personne
  return iSub === iSup - 1;
}
