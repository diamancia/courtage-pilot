import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from './roles';

// -----------------------------------------------------------------------------
// Session pilote : cookie httpOnly signé (HMAC-SHA256). Pas de mot de passe pour
// le pilote (tenant unique PILOTE) ; la signature empêche juste de forger un rôle.
// Google OAuth par tenant viendra plus tard (cf CLAUDE.md).
// -----------------------------------------------------------------------------

export type { Role };

export type Session = {
  role: Role;
  tenantId: string;
  cabinetId?: string;
  cabinetNom?: string;
  /** Compte nominatif (si connexion « en tant que » une personne). */
  userId?: string;
  userNom?: string;
  /** issued-at (ms epoch) */
  iat: number;
};

export const SESSION_COOKIE = 'cp_session';
const MAX_AGE_SECONDS = 60 * 60 * 12; // 12 h

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET manquant (cf web/.env)');
  return s;
}

function b64url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function sign(body: string): string {
  return createHmac('sha256', secret()).update(body).digest('base64url');
}

/** Sérialise + signe une session en `body.signature`. */
export function serializeSession(session: Session): string {
  const body = b64url(JSON.stringify(session));
  return `${body}.${sign(body)}`;
}

/** Vérifie la signature et renvoie la session, ou null si invalide/expirée. */
export function parseSession(token: string | undefined): Session | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = sign(body);
  // Comparaison à temps constant (longueurs égales attendues).
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Session;
    if (Date.now() - session.iat > MAX_AGE_SECONDS * 1000) return null;
    return session;
  } catch {
    return null;
  }
}

/** Lit la session courante depuis les cookies (Server Components / actions). */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return parseSession(store.get(SESSION_COOKIE)?.value);
}

/** Session courante, ou redirection vers /login si absente. À utiliser en tête de page/action. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect('/login');
  return session!;
}

/** Écrit le cookie de session (à appeler dans une Server Action / Route Handler). */
export async function setSessionCookie(session: Session): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, serializeSession(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
