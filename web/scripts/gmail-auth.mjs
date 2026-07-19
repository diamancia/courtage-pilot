// Récupère un GOOGLE_REFRESH_TOKEN via le flux OAuth "installed app" (loopback).
// Prérequis : GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET dans web/.env (client OAuth de
// type "Application de bureau" recommandé — la redirection loopback est alors autorisée
// sans configuration ; si client "Web", ajoute http://127.0.0.1:53682 aux URI de redirection).
//
// Lancer : cd web && npm run gmail:auth
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

/** Écrit/remplace GOOGLE_REFRESH_TOKEN dans web/.env (cwd = web quand lancé via npm). */
function ecrireRefreshToken(token) {
  const path = '.env';
  let env = '';
  try {
    env = readFileSync(path, 'utf8');
  } catch {
    /* pas de .env : on le crée */
  }
  const line = `GOOGLE_REFRESH_TOKEN=${token}`;
  if (/^GOOGLE_REFRESH_TOKEN=.*$/m.test(env)) {
    env = env.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line);
  } else {
    env = env.replace(/\s*$/, '') + '\n' + line + '\n';
  }
  writeFileSync(path, env);
}

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('\n❌ Ajoute d’abord dans web/.env :');
  console.error('   GOOGLE_CLIENT_ID=...apps.googleusercontent.com');
  console.error('   GOOGLE_CLIENT_SECRET=...\n');
  process.exit(1);
}

const PORT = Number(process.env.GMAIL_AUTH_PORT ?? 53682);
const REDIRECT = `http://127.0.0.1:${PORT}`;
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly', // lire les mails entrants
  'https://www.googleapis.com/auth/gmail.send', // envoyer les réponses
  'https://www.googleapis.com/auth/drive.file', // archivage Drive (fichiers créés par l'app)
].join(' ');

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline', // -> délivre un refresh_token
    prompt: 'consent', // force le renvoi du refresh_token même si déjà autorisé
  }).toString();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', REDIRECT);
  const err = url.searchParams.get('error');
  const code = url.searchParams.get('code');

  if (err) {
    res.end(`Erreur OAuth : ${err}`);
    console.error('\n❌ Erreur OAuth :', err);
    server.close();
    process.exit(1);
  }
  if (!code) {
    res.end('En attente du code…');
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const data = await tokenRes.json();
    if (!tokenRes.ok || !data.refresh_token) {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<h2>❌ Échec — voir le terminal.</h2>');
      console.error('\n❌ Échec de l’échange de token :', data);
      console.error('(Si pas de refresh_token : révoque l’accès de l’app sur https://myaccount.google.com/permissions puis relance.)');
      server.close();
      process.exit(1);
    }

    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<h2>✅ Autorisé. Reviens dans le terminal — tu peux fermer cet onglet.</h2>');

    ecrireRefreshToken(data.refresh_token);
    console.log('\n=== ✅ SUCCÈS ===');
    console.log('GOOGLE_REFRESH_TOKEN écrit automatiquement dans web/.env.');
    console.log('Vérifie que GMAIL_ADDRESS=... est bien la boîte autorisée.\n');
    server.close();
    setTimeout(() => process.exit(0), 100);
  } catch (e) {
    res.end('Erreur réseau — voir terminal.');
    console.error('\n❌ Erreur :', e);
    server.close();
    process.exit(1);
  }
});

server.listen(PORT, () => {
  console.log('\n1) Une page Google va s’ouvrir (sinon copie l’URL ci-dessous).');
  console.log('2) Connecte-toi avec LA BOÎTE DU RÉSEAU (celle en utilisateur test).');
  console.log('3) Si « app non vérifiée » : Paramètres avancés → Continuer.\n');
  console.log(authUrl + '\n');
  try {
    spawn('cmd', ['/c', 'start', '', authUrl], { stdio: 'ignore', detached: true });
  } catch {
    /* ouverture auto échouée : l’utilisateur copie l’URL */
  }
});
