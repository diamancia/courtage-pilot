/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Prisma est externalisé côté serveur (pas bundlé dans les Server Components).
  serverExternalPackages: ['@prisma/client', 'prisma'],
  // Ancre la racine sur web/ (des lockfiles parasites existent plus haut).
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
