// Modèle de rôles & capacités (client-safe, importable partout).
// Chaîne de supervision validée par le porteur (2026-07-19) :
//   charge_clientele < responsable_cabinet < animateur_commercial
//   < responsable_reseau < directeur_commercial < admin
// - Chacun supervise le niveau juste en dessous (affectation de tâches).
// - Le directeur commercial (et l'admin) peuvent affecter à n'importe qui.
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
// Chaîne de supervision (module Tâches) :
// chacun affecte au niveau JUSTE en dessous ; directeur & admin → à n'importe qui.
// ---------------------------------------------------------------------------

/** Rôles auxquels `role` peut AFFECTER une tâche. */
export function rolesSubordonnes(role: Role): Role[] {
  if (role === 'admin' || role === 'directeur_commercial') {
    return ROLES.filter((r) => r !== 'admin' && ROLE_NIVEAU[r] < ROLE_NIVEAU[role]);
  }
  const niveau = ROLE_NIVEAU[role];
  return ROLES.filter((r) => ROLE_NIVEAU[r] === niveau - 1);
}

/** `sup` supervise-t-il (directement ou non) `sub` ? (lecture chaîne de rapports) */
export function supervise(sup: Role, sub: Role): boolean {
  if (sup === 'admin' || sup === 'directeur_commercial') return ROLE_NIVEAU[sub] < ROLE_NIVEAU[sup];
  return ROLE_NIVEAU[sub] === ROLE_NIVEAU[sup] - 1;
}
