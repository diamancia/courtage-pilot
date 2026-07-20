import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { RapportsModule } from '@/components/RapportsModule';

export const dynamic = 'force-dynamic';

export default async function RapportsActiviteDirectionPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; ouvrir?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');
  const { ok, error, ouvrir } = await searchParams;
  return <RapportsModule session={session} ok={ok} error={error} ouvrir={ouvrir} />;
}
