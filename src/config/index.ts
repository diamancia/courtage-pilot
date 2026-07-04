// courtage-pilot — chargement config (env + fichiers JSON de config/)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
// src/config -> racine projet
const projectRoot = join(here, '..', '..');
const configDir = join(projectRoot, 'config');

function readJson<T>(relPath: string): T {
  return JSON.parse(readFileSync(join(configDir, relPath), 'utf-8')) as T;
}

// --- Env ---
export interface AppConfig {
  port: number;
  host: string;
  logLevel: string;
  anthropicApiKey: string | undefined;
  anthropicModel: string;
  confidenceThreshold: number;
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '0.0.0.0',
    logLevel: env.LOG_LEVEL ?? 'info',
    anthropicApiKey: env.ANTHROPIC_API_KEY,
    anthropicModel: env.ANTHROPIC_MODEL ?? 'claude-opus-4-8',
    confidenceThreshold: Number(env.CLASSIFICATION_CONFIDENCE_THRESHOLD ?? 0.8),
  };
}

// --- Fichiers de config metier ---
export interface RoutingRule {
  type: string;
  sous_type: string;
  departement: string;
  delai_cible_jours: number | null;
}

export interface RoutingMatrix {
  routage: RoutingRule[];
  responsables_manquants?: unknown;
}

export function loadRoutingMatrix(): RoutingMatrix {
  return readJson<RoutingMatrix>('routing_matrix.json');
}

export interface CapsConfig {
  classement_client: Record<string, { label: string; taux_base: number }>;
  bonification_fidelite: Record<string, unknown>;
  plafonds_par_branche: Record<string, Record<string, number | string>>;
  nouveaux_clients: Record<string, unknown>;
}

export function loadCaps(): CapsConfig {
  return readJson<CapsConfig>('caps.json');
}

export interface CabinetConfig {
  code: string;
  nom: string;
  type: 'agent' | 'courtier' | 'demarcheur';
  ville?: string;
  email?: string;
  telephone?: string;
  segment?: string;
  branches_actives: string[];
  objectifs_annuels_2026?: Record<string, { devis: number; affaires_nouvelles: number }>;
}

export interface CabinetsConfig {
  cabinets: CabinetConfig[];
}

export function loadCabinets(): CabinetsConfig {
  return readJson<CabinetsConfig>('cabinets.json');
}

export interface DepartementSeed {
  code: string;
  nom: string;
  categorie: 'metier' | 'transverse';
  branche: string | null;
}

export interface DepartementsConfig {
  departements: DepartementSeed[];
}

export function loadDepartements(): DepartementsConfig {
  return readJson<DepartementsConfig>('departements.json');
}

export interface ProduitSeed {
  code: string;
  label: string;
}

export interface BrancheSeed {
  label: string;
  services: string[];
  produits: ProduitSeed[];
}

export interface ProduitsConfig {
  branches: Record<string, BrancheSeed>;
  reclamation_origines: string[];
  conversion_types: { code: string; label: string }[];
}

export function loadProduits(): ProduitsConfig {
  return readJson<ProduitsConfig>('produits.json');
}
