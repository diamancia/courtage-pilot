import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { homePath } from '@/lib/roles';

export default async function Home() {
  const session = await requireSession();
  redirect(homePath(session.role));
}
