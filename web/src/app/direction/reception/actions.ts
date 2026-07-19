'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can } from '@/lib/roles';
import { ingererMails } from '@/lib/ingest';

// Relever la boîte : réservé aux rôles réseau (vue de tous les cabinets).
export async function releverBoite(formData: FormData) {
  const session = await getSession();
  if (!session || !can(session.role, 'tousCabinets')) redirect('/login');

  // <input type="date"> renvoie AAAA-MM-JJ ; Gmail attend AAAA/MM/JJ.
  const depuis = String(formData.get('depuis') ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(depuis)) redirect('/direction/reception?err=date');
  const apres = depuis.replace(/-/g, '/');

  const max = Math.min(Math.max(Number(formData.get('max') ?? 20) || 20, 1), 100);

  const res = await ingererMails(session!.tenantId, { apres, max });

  revalidatePath('/direction/reception');
  revalidatePath('/direction/flux');
  revalidatePath('/direction/envois');

  const params = new URLSearchParams({
    importes: String(res.importes),
    ignores: String(res.ignores),
    depuis,
  });
  if (res.erreurs.length) params.set('err', res.erreurs[0].slice(0, 200));
  redirect(`/direction/reception?${params.toString()}`);
}
