import 'server-only';

// Envoi d'e-mails via l'API Gmail (OAuth2 du réseau, refresh token).
// Pas de dépendance `googleapis` : on parle directement à l'API en `fetch` (léger,
// même approche que web/scripts/gmail-auth.mjs). Le refresh token vient de web/.env.

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export type EnvoiResult =
  | { ok: true; simule: true; id: null } // adresse fictive @pilote.test : rien n'est parti
  | { ok: true; simule: false; id: string } // e-mail réellement expédié
  | { ok: false; simule: false; erreur: string };

/**
 * Adresse de démonstration non délivrable (données de seed : `<service>@…pilote.test`).
 * On ne tente jamais un envoi réel vers ces adresses (ça bouncerait). On simule.
 */
export function estAdresseFictive(email: string): boolean {
  return /(?:@|\.)pilote\.test$/i.test(email.trim());
}

function config() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const refresh = process.env.GOOGLE_REFRESH_TOKEN;
  const from = process.env.GMAIL_ADDRESS;
  if (!id || !secret || !refresh || !from) return null;
  return { id, secret, refresh, from };
}

/** Le vrai envoi Gmail est-il configuré (toutes les variables présentes) ? */
export function gmailPret(): boolean {
  return config() !== null;
}

/** Adresse de la boîte surveillée / expéditrice (ou null si non configurée). */
export function boiteSurveillee(): string | null {
  return config()?.from ?? null;
}

/**
 * Jeton d'accès Gmail pour les autres modules (lecture des entrants).
 * Renvoie null si Gmail n'est pas configuré ; lève si Google refuse le jeton.
 */
export async function obtenirAccessToken(): Promise<string | null> {
  const c = config();
  if (!c) return null;
  return accessToken(c);
}

type Config = NonNullable<ReturnType<typeof config>>;

/** Échange le refresh token contre un access token court (~1h). */
async function accessToken(c: Config): Promise<string> {
  const body = new URLSearchParams({
    client_id: c.id,
    client_secret: c.secret,
    refresh_token: c.refresh,
    grant_type: 'refresh_token',
  });
  const r = await fetch(TOKEN_URL, { method: 'POST', body });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) {
    // invalid_grant = refresh token expiré/révoqué (app en mode « Test » Google = 7 jours).
    if (j.error === 'invalid_grant') {
      throw new Error('Autorisation Google expirée. Relancez « cd web && npm run gmail:auth ».');
    }
    throw new Error(`Google refuse le jeton : ${j.error_description || j.error || `HTTP ${r.status}`}`);
  }
  return j.access_token;
}

/** Encode l'objet en « encoded-word » MIME s'il contient des accents (non-ASCII). */
function encoderObjet(objet: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(objet)) return objet;
  return `=?UTF-8?B?${Buffer.from(objet, 'utf8').toString('base64')}?=`;
}

/** Construit le message RFC 822 (en-têtes + corps texte UTF-8). */
function construireMime(from: string, to: string, objet: string, corps: string): string {
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encoderObjet(objet)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(corps, 'utf8').toString('base64'),
  ].join('\r\n');
}

function base64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Envoie un e-mail. Ne lève jamais : renvoie un résultat typé pour que l'appelant
 * décide de la suite (marquer envoyé / garder en brouillon / afficher l'erreur).
 */
export async function envoyerEmailGmail(opts: { to: string; objet: string; corps: string }): Promise<EnvoiResult> {
  const to = opts.to.trim();
  if (!to) return { ok: false, simule: false, erreur: 'Destinataire manquant.' };
  if (estAdresseFictive(to)) return { ok: true, simule: true, id: null };

  const c = config();
  if (!c) {
    return {
      ok: false,
      simule: false,
      erreur: 'Gmail non configuré (GOOGLE_CLIENT_ID / SECRET / REFRESH_TOKEN / GMAIL_ADDRESS manquants dans web/.env).',
    };
  }

  try {
    const token = await accessToken(c);
    const raw = base64url(construireMime(c.from, to, opts.objet, opts.corps));
    const r = await fetch(SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });
    const j = (await r.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!r.ok || !j.id) {
      return { ok: false, simule: false, erreur: j.error?.message || `Envoi refusé par Gmail (HTTP ${r.status}).` };
    }
    return { ok: true, simule: false, id: j.id };
  } catch (e) {
    return { ok: false, simule: false, erreur: e instanceof Error ? e.message : 'Erreur inconnue à l’envoi.' };
  }
}
