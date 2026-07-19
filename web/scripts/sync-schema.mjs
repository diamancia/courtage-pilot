// Copie le schéma Prisma racine (source de vérité unique) dans web/prisma/,
// pour que `prisma generate` résolve le client dans web/node_modules.
// Le fichier copié est git-ignoré : on ne maintient JAMAIS deux schémas à la main.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../prisma/schema.prisma');
const destDir = resolve(here, '../prisma');
const dest = resolve(destDir, 'schema.prisma');

if (!existsSync(src)) {
  console.error(`[sync-schema] schéma racine introuvable : ${src}`);
  console.error('[sync-schema] (sur Vercel, régler Root Directory = racine du repo, cf CONTEXT.md)');
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
copyFileSync(src, dest);
console.log(`[sync-schema] ${src} -> ${dest}`);
