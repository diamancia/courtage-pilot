// courtage-pilot — pipeline Gmail (OAuth2 + Pub/Sub) — SQUELETTE.
//
// Cette couche est volontairement non branchee : elle documente l'architecture
// cible et fournit les points d'extension. Elle necessite, pour tourner en reel :
//   - une app OAuth2 Google (GOOGLE_CLIENT_ID / SECRET / REDIRECT)
//   - le refresh_token OAuth de CHAQUE tenant (stocke en DB, jamais melange)
//   - un topic + subscription Pub/Sub (GMAIL_PUBSUB_*)
//   - la librairie googleapis (a ajouter : `npm i googleapis`)
//
// Flux cible :
//   Gmail (watch) --push--> Pub/Sub --> webhook Fastify --> enqueue BullMQ
//     --> worker : fetch message -> processEmail() -> persistance Postgres
//        -> archivage Drive -> miroir Sheet (cosmetique)
import type { RawEmail } from '../domain/types.js';

/** Reference OAuth d'un tenant (le token vit en DB, pas ici). */
export interface TenantGmailAuth {
  tenantId: string;
  googleOauthTokenRef: string;
}

/** Notification Pub/Sub decodee (Gmail push). */
export interface GmailPushNotification {
  emailAddress: string;
  historyId: string;
}

/**
 * Etablit un `users.watch` Gmail pour un tenant afin de recevoir les push Pub/Sub.
 * TODO(prod) : implementer avec googleapis + le refresh_token du tenant.
 */
export async function startGmailWatch(_auth: TenantGmailAuth): Promise<void> {
  throw new Error('startGmailWatch: non implemente — requiert googleapis + OAuth tenant.');
}

/**
 * Recupere les messages nouveaux depuis un historyId et les convertit en RawEmail.
 * TODO(prod) : gmail.users.history.list -> messages.get -> extraction subject/body.
 */
export async function fetchNewEmails(
  _auth: TenantGmailAuth,
  _notification: GmailPushNotification,
): Promise<RawEmail[]> {
  throw new Error('fetchNewEmails: non implemente — requiert googleapis + OAuth tenant.');
}

/**
 * Decode le message base64 d'une enveloppe Pub/Sub push en notification Gmail.
 * Implemente (pure) : utile des maintenant pour le webhook.
 */
export function decodePubSubMessage(data: string): GmailPushNotification {
  const json = Buffer.from(data, 'base64').toString('utf-8');
  return JSON.parse(json) as GmailPushNotification;
}
