# Connecter Gmail à courtage-pilot — obtenir les credentials Google

Objectif : permettre à l'appli de **lire** les mails entrants de la boîte du réseau
(ingestion → routage par expéditeur) et d'**envoyer** les réponses validées.

On utilise **OAuth 2.0 + refresh token** : ça marche avec n'importe quelle boîte
Gmail (perso ou Google Workspace), sans serveur Google Workspace admin.

À la fin, tu me fournis **3 valeurs** (à mettre dans `web/.env` et `.env`) :

```
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxxxxxxx
GOOGLE_REFRESH_TOKEN=1//xxxxxxxx
GMAIL_ADDRESS=laboite@du-reseau.com   # la boîte à lire/envoyer
```

---

## Étape 1 — Créer un projet Google Cloud
1. Va sur **https://console.cloud.google.com/**
2. En haut, sélecteur de projet → **Nouveau projet** → nomme-le `courtage-pilot` → **Créer**.
3. Vérifie qu'il est bien sélectionné (nom affiché en haut).

## Étape 2 — Activer l'API Gmail
1. Menu ☰ → **API et services** → **Bibliothèque**.
2. Cherche **Gmail API** → **Activer**.
   *(Plus tard, pour l'archivage : active aussi **Google Drive API**.)*

## Étape 3 — Écran de consentement OAuth
1. **API et services** → **Écran de consentement OAuth**.
2. Type d'utilisateur : **Externe** → **Créer**.
3. Renseigne : nom de l'appli (`courtage-pilot`), email d'assistance, email développeur → **Enregistrer et continuer**.
4. **Champs d'application (scopes)** → **Ajouter** → colle ces 2 (ou 3) scopes :
   - `https://www.googleapis.com/auth/gmail.readonly` (lire les mails entrants)
   - `https://www.googleapis.com/auth/gmail.send` (envoyer les réponses)
   - *(optionnel plus tard)* `https://www.googleapis.com/auth/drive.file` (archivage Drive)
   → **Mettre à jour** → **Enregistrer et continuer**.
5. **Utilisateurs test** → **Ajouter** → mets l'**adresse Gmail de la boîte du réseau**
   (tant que l'app est en mode « Test », seuls ces comptes peuvent l'autoriser — c'est parfait pour le pilote).
   → **Enregistrer et continuer**.

## Étape 4 — Créer l'ID client OAuth
1. **API et services** → **Identifiants** → **Créer des identifiants** → **ID client OAuth**.
2. Type d'application : **Application de bureau** (le plus simple pour récupérer un refresh token).
3. Nomme-le `courtage-pilot-cli` → **Créer**.
4. Google affiche **ID client** et **Code secret du client** → **note-les** (ou télécharge le JSON).
   → ce sont tes `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`.

## Étape 5 — Obtenir le refresh token

### Option A (rapide, sans code) — OAuth Playground
1. Va sur **https://developers.google.com/oauthplayground/**
2. En haut à droite, ⚙️ (Settings) → coche **« Use your own OAuth credentials »** →
   colle ton **Client ID** et **Client secret**.
3. À gauche, dans **« Input your own scopes »**, colle :
   `https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send`
   → **Authorize APIs**.
4. Connecte-toi avec **la boîte du réseau** (celle mise en utilisateur test) → autorise.
   *(Si un avertissement « app non vérifiée » apparaît : Paramètres avancés → Continuer. Normal en mode test.)*
5. **Exchange authorization code for tokens** → tu obtiens un **Refresh token** (`1//...`).
   → c'est ton `GOOGLE_REFRESH_TOKEN`.

> ⚠️ Pour que l'Option A marche, ajoute temporairement l'URL de redirection
> `https://developers.google.com/oauthplayground` dans ton ID client OAuth (Étape 4),
> **OU** crée un ID client de type **Application Web** avec cette redirect URI.

### Option B — script fourni (quand tu me donnes Client ID + Secret)
Je peux ajouter un petit script `npm run gmail:auth` qui ouvre le consentement et
récupère le refresh token automatiquement. Dis-le-moi et je le code.

## Étape 6 — Me transmettre les valeurs
Colle-moi (ou écris directement dans `web/.env` et `.env`) :
```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REFRESH_TOKEN=...
GMAIL_ADDRESS=...
```
Ensuite je branche : (1) l'**envoi réel** (remplace le `TODO(Gmail)` dans `envoyerReponse`,
et l'auto-envoi des dérogations), puis (2) l'**ingestion** des mails entrants
(routés par expéditeur → `origineFlux`).

---

## Notes de sécurité
- Ces secrets sont **git-ignorés** (`.env`). Ne les commite jamais.
- Le refresh token = accès durable à la boîte : traite-le comme un mot de passe.
- Multi-tenant (plus tard) : le refresh token de **chaque** cabinet/réseau client sera stocké
  chiffré en DB, jamais mélangé (cf CLAUDE.md).
- En prod (app publiée hors mode test), Google peut demander une **vérification** de l'app
  pour les scopes Gmail sensibles. Pour le pilote (mode test + utilisateurs test), pas besoin.

## Alternative (si le réseau est sous Google Workspace)
Si la boîte est un compte **Google Workspace** administré, on peut utiliser un
**compte de service + délégation à l'échelle du domaine** (server-to-server, sans refresh
token utilisateur). Plus propre à grande échelle, mais nécessite un accès **admin Workspace**.
Dis-moi si c'est le cas et je documente cette variante.
