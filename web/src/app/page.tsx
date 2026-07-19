import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { homePath } from '@/lib/roles';

export default async function Home() {
  const session = await getSession();
  if (!session) redirect('/login');
  redirect(homePath(session.role));
}
