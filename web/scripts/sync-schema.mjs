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
  // Source racine indisponible (typiquement Vercel avec Root Directory = web, où
  // ../prisma est hors périmètre). On se rabat sur la copie committée dans web/prisma.
  if (existsSync(dest)) {
    console.warn(`[sync-schema] schéma racine absent (${src}) — on garde la copie committée : ${dest}`);
    process.exit(0);
  }
  console.error(`[sync-schema] schéma introuvable (ni ${src} ni ${dest}).`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
copyFileSync(src, dest);
console.log(`[sync-schema] ${src} -> ${dest}`);
