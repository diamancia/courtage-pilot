import 'server-only';
import { prisma } from './prisma';

const RECENT_LIMIT = 100;

export async function getFluxData(tenantId: string, origine?: string | null) {
  const emailWhere = origine ? { tenantId, origineFlux: origine } : { tenantId };
  const [emails, affaires, emailsTotal, pendingCount, affairesTotal, byType] = await Promise.all([
    prisma.emailTraite.findMany({
      where: emailWhere,
      orderBy: { createdAt: 'desc' },
      take: RECENT_LIMIT,
      select: {
        id: true,
        gmailMessageId: true,
        typeClassifie: true,
        confiance: true,
        statut: true,
        origineFlux: true,
        statutDemande: true,
        referenceDossier: true,
        dataExtraite: true,
        emailEnvoyeLe: true,
        createdAt: true,
        cabinet: { select: { nom: true } },
      },
    }),
    prisma.affaire.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: RECENT_LIMIT,
      select: {
        id: true,
        type: true,
        sousType: true,
        origine: true,
        statut: true,
        emailEnvoyeLe: true,
        createdAt: true,
        cabinet: { select: { nom: true } },
      },
    }),
    prisma.emailTraite.count({ where: { tenantId } }),
    prisma.emailTraite.count({ where: { tenantId, statut: 'pending_review' } }),
    prisma.affaire.count({ where: { tenantId } }),
    prisma.emailTraite.groupBy({
      by: ['typeClassifie'],
      where: { tenantId },
      _count: { _all: true },
    }),
  ]);

  const typeBreakdown = byType
    .map((r) => ({ type: r.typeClassifie, count: r._count._all }))
    .sort((a, b) => b.count - a.count);

  return {
    emails,
    affaires,
    kpis: {
      emailsTotal,
      pendingCount,
      traiteCount: emailsTotal - pendingCount,
      affairesTotal,
      typesDistincts: typeBreakdown.length,
    },
    typeBreakdown,
  };
}

export type FluxData = Awaited<ReturnType<typeof getFluxData>>;
