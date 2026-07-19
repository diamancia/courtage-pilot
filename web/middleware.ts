import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

// Garde légère au niveau edge : redirige vers /login si aucun cookie de session.
// La vérification FORTE (signature + rôle) est faite côté Node dans les layouts
// de /direction et /cabinet (session.ts utilise node:crypto).
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has(SESSION_COOKIE);
  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('from', req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/direction/:path*', '/cabinet/:path*'],
};
