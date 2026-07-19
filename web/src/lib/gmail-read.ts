import 'server-only';
import { obtenirAccessToken } from '@/lib/gmail';

// Lecture des mails ENTRANTS de la boîte surveillée (scope gmail.readonly).
// On liste les identifiants puis on lit chaque message (expéditeur, objet, corps texte).

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

export type MailEntrant = {
  id: string;
  fromNom: string;
  fromEmail: string;
  objet: string;
  corps: string;
  recuLe: Date;
};

type Header = { name: string; value: string };
type Part = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; size?: number };
  parts?: Part[];
};

function entete(headers: Header[], nom: string): string {
  return headers.find((h) => h.name.toLowerCase() === nom.toLowerCase())?.value ?? '';
}

/** « Prénom Nom <a@b.com> » -> { nom, email } */
export function parserExpediteur(from: string): { nom: string; email: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { nom: m[1].replace(/^"|"$/g, '').trim(), email: m[2].trim().toLowerCase() };
  return { nom: '', email: from.trim().toLowerCase() };
}

function decoder(data?: string): string {
  if (!data) return '';
  return Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

/** Convertit un corps HTML en texte lisible (fallback quand pas de text/plain). */
function htmlVersTexte(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Cherche le corps : text/plain en priorité, sinon text/html converti. */
function extraireCorps(payload: Part): string {
  const plains: string[] = [];
  const htmls: string[] = [];
  const visiter = (p: Part) => {
    if (p.filename) return; // pièce jointe : ignorée
    if (p.mimeType === 'text/plain' && p.body?.data) plains.push(decoder(p.body.data));
    else if (p.mimeType === 'text/html' && p.body?.data) htmls.push(decoder(p.body.data));
    p.parts?.forEach(visiter);
  };
  visiter(payload);
  if (plains.length) return plains.join('\n').trim();
  if (htmls.length) return htmlVersTexte(htmls.join('\n'));
  return '';
}

async function appel<T>(url: string, token: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message || `Gmail a répondu ${r.status}`);
  return j;
}

/**
 * Liste les identifiants des mails reçus depuis une date (format Gmail AAAA/MM/JJ).
 * `max` borne le nombre pour ne pas avaler toute la boîte.
 */
export async function listerMailsEntrants(apres: string, max = 20): Promise<string[]> {
  const token = await obtenirAccessToken();
  if (!token) throw new Error('Gmail non configuré (variables GOOGLE_* / GMAIL_ADDRESS).');
  const q = `in:inbox -in:chats after:${apres}`;
  const url = `${API}/messages?q=${encodeURIComponent(q)}&maxResults=${Math.min(max, 100)}`;
  const j = await appel<{ messages?: { id: string }[] }>(url, token);
  return (j.messages ?? []).map((m) => m.id);
}

/** Lit un mail complet (expéditeur, objet, corps texte). */
export async function lireMail(id: string): Promise<MailEntrant | null> {
  const token = await obtenirAccessToken();
  if (!token) return null;
  const j = await appel<{ payload?: { headers?: Header[] } & Part; internalDate?: string }>(
    `${API}/messages/${id}?format=full`,
    token,
  );
  const headers = j.payload?.headers ?? [];
  const { nom, email } = parserExpediteur(entete(headers, 'From'));
  return {
    id,
    fromNom: nom,
    fromEmail: email,
    objet: entete(headers, 'Subject') || '(sans objet)',
    corps: j.payload ? extraireCorps(j.payload) : '',
    recuLe: j.internalDate ? new Date(Number(j.internalDate)) : new Date(),
  };
}
