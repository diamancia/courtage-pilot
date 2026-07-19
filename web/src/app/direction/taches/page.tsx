import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { TachesModule } from '@/components/TachesModule';

export const dynamic = 'force-dynamic';

export default async function TachesDirectionPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; personne?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');
  const { ok, error, personne } = await searchParams;
  return <TachesModule session={session} ok={ok} error={error} personne={personne} />;
}
