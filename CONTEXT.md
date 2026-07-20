# 🧭 CONTEXTE courtage-pilot — coller en début de session Claude Code

> Fichier de reprise rapide. Mis à jour à la fin de chaque étape.
> Dernière mise à jour : **2026-07-19**

**Projet** : SaaS multi-tenant de supervision commerciale pour réseaux d'intermédiaires
d'assurance (RMA Watanya, Maroc). Hiérarchie : Direction → Cabinet → Équipe → Agent. FR only.

## Stack (verrouillée, cf CLAUDE.md)
- Backend : Node.js + TypeScript (ESM) + **Fastify** (pas Express)
- DB : **Supabase Postgres** — multi-tenant, `tenant_id` non-null partout. LIVE.
- ORM : Prisma (`prisma db push`, PAS migrate). Queue : BullMQ + Redis (pas encore branché).
- IA classif : `@anthropic-ai/sdk`, `claude-opus-4-8`, JSON strict. Fallback stub offline.
- Frontend (à démarrer) : Next.js + Vercel.

## État (au 2026-07-04)
- ✅ Scaffold TS complet, 37 tests passent, typecheck OK.
- ✅ Supabase branché. **⚠️ NOUVELLE base depuis le 2026-07-19** : projet `njzxegemruqritlgnvnz`,
  région **eu-west-1**, **Session pooler** (ancienne `uiqzdetxdxqbijkxlkxd`/eu-central-1 sauvegardée
  dans `backups/old-supabase-url-2026-07-19.txt`). Rempli via `web/scripts/seed-nouvelle-base.mjs`
  (10 cabinets + 6 comptes + listes) après `npm run prisma:seed` (socle). Base neuve = 0 affaire.
- ✅ Schéma poussé + seed (tenant PILOTE, 24 départements, 15 règles routage).
- ✅ Chaîne end-to-end prouvée sur Supabase : `npm run demo:persist` → 8 EmailTraite + 4 Affaire.

## Fichiers clés
- `prisma/schema.prisma` — modèle multi-tenant complet.
- `src/classification/` — Claude classifier + stub offline + seuil confiance 0.80.
- `src/routing/db-router.ts` — routage LU en DB (tenant-aware).
- `src/persistence/` — repos (Prisma + InMemory) + `persist.ts`.
- `src/gestes/engine.ts` — moteur gestes commerciaux (caps.json).
- `src/cli/demo-persist.ts` — démo end-to-end Supabase. `src/cli/report.ts` — dashboard HTML.
- `config/` — caps, cabinets, routing_matrix, produits, departements.
- `.env` — DATABASE_URL Supabase (git-ignoré, NON régénérable — à conserver).

## 🔴 État au 2026-07-14 — dernières livraisons

**Envoi Gmail réel : FAIT ET PROUVÉ.** `web/src/lib/gmail.ts` (`envoyerEmailGmail`, `fetch` brut, sans dépendance googleapis) : refresh token → access token → `messages/send` (MIME UTF-8, objet accentué encodé). Branché sur `direction/actions.ts` `envoyerReponse` + auto-envoi dérogation (échec → reste en brouillon, jamais « envoyé » à tort). **Adresses `@…pilote.test` = envoi SIMULÉ** (sécurité anti-bounce). Mail réel envoyé et reçu (id 19f5305142e255b9).
⚠️ Le refresh token d'une app Google en mode « Test » **expire à 7 jours** → si `invalid_grant` : `cd web && npm run gmail:auth`.

**Base remise à zéro (2026-07-11)** à la demande du porteur : données de test purgées (mails, affaires, réponses, gestes, leads…), **socle conservé** (tenant, Cabinet Démo, 24 départements, 15 règles routage, 9 compagnies + 109 contacts). Sauvegarde : `backups/backup-avant-purge-*.json`.

**Comptes nominatifs + délégations.** `User` a `nom`, `actif`, `partApporteur`. Login « **Se connecter en tant que…** » (`loginAsUser`) → session porte `userId`/`userNom`. 4 comptes seedés (Directrice Réseau=admin, Responsable Réseau, Chef Cabinet Démo, Agent Cabinet Démo). Tables `Delegation` + `DemandeAutorisation`. `web/src/lib/droits.ts` → `aDroit(session, cap)` = rôle **OU** délégation. Barre « 🔐 Demander une autorisation » en bas de l'appli → l'admin approuve/refuse dans `/direction/admin`.

**Listes déroulantes configurables.** Table générique `OptionListe` + `web/src/lib/options.ts`. Liste `source_lead` (10 valeurs) utilisée dans `/cabinet/leads` (select + filtre + bouton « + Ajouter » gaté sur capacité `gererListes`). Liste `campagne` (Challenge Auto, Risques divers, Capitalisation, Autre).

**Module commissions d'apport.** `config/commissions.json` = **taux réels SANAD** par produit + `part_apporteur_defaut: 0.5`. Règle : **commission = taux_réel(produit) × part_apporteur × prime**. `web/src/lib/commissions.ts`. `Affaire` a `apporteurId`, `prime`, `campagne` (type `apport`). Écran **`/cabinet/affaires`** (« Mes commissions ») : saisie + filtres (cases à cocher types + campagne) + graphiques. Écran **`/direction/apporteurs`** : agrégat par apporteur (nom, **rôle interne**, part **éditable** par capacité `commissions`) + graphiques.

**Design + navigation.** Thème « Apple » : violet `#7c3aed` / bleu `#2563eb` / canari `#ffd63a`, verre dépoli, boutons 3D (globals.css). **Bouton jour/nuit** (`ThemeToggle`, localStorage + `data-theme`, script no-flash dans `layout.tsx`). Chiffres en couleur pleine contrastée (`--kpi-num`, `--money`). **Accueil en cartes visuelles** (`HubCards`, icônes SVG par rubrique) : `/direction` et `/cabinet/accueil` (= nouveaux `homePath`). **Kit graphiques maison** `Charts.tsx` : `Donut` (camembert) + `Histogram`.

## 🖥️ Front Next.js (`web/`) — LIVRÉ le 2026-07-04
- App **Next.js 15 App Router + TS** dans `web/` (auto-suffisant, `npm run dev` → http://localhost:3001).
- **Prisma partagé** : `web/scripts/sync-schema.mjs` copie `../prisma/schema.prisma` (source unique)
  dans `web/prisma/` avant `prisma generate` (pré-hooké sur dev/build/postinstall). La copie est git-ignorée.
- **Connexion + rôles** : `/login` → 2 faces. Direction (supervise tout) / Cabinet (choix cabinet en DB).
  Session = cookie httpOnly **signé HMAC** (`web/src/lib/session.ts`, secret `SESSION_SECRET` dans `web/.env`).
  Garde edge légère (`middleware.ts`) + garde forte Node dans les layouts `direction/` et `cabinet/`.
- **Écran Direction** `/direction/flux` = **table de contrôle des flux** : KPI (mails, à revoir, affaires,
  types) + table Mails classifiés + table Affaires, **lus en direct de Supabase** (`web/src/lib/flux.ts`).
  Vérifié : 8 EmailTraite / 4 Affaire / 1 cabinet réellement affichés.
- **Face Cabinet** `/cabinet` = **écran de qualification/injection** (client `InjectionForm.tsx` + Server Actions dans `cabinet/actions.ts`).
  Flux : (1) saisie objet+corps → (2) **Analyser** = proposition auto du type + sousType (moteur mots-clés `lib/qualify.ts`, ou Claude API si `ANTHROPIC_API_KEY` — sinon repli), ÉDITABLE à la main → (3) champs conditionnels (montant sinistre, n° attestation/dossier, montant geste, client, origine, commentaire) → (4) **routage** vers département+destinataire du répertoire (`lib/routing.ts`, produit→branche→défaut) + **aperçu du mail formaté** (`lib/mail-template.ts`) → **Injecter**.
  Persistance (`enregistrerInjection`) : `EmailTraite` (dataExtraite=tous les champs, statut traite/pending_review selon confiance≥0.8 & routage) + `Affaire` si type∈{sinistre,réclamation,souscription} + `GesteCommercial` si montant geste + `ReponseAuto` brouillon (= mail prêt à envoyer). tenantId+cabinetId TOUJOURS de la session.
  **Prouvé end-to-end** (POST action réelle) : +2 EmailTraite, +1 Affaire, +2 ReponseAuto, +1 Geste ; mail routé vers `sinistres_auto@pilote.test` avec récap complet.
  - **Qualification EN DIRECT** (`web/src/lib/keywords.ts`, longue liste FR partagée client/serveur) : en tapant, le type + produit se remplissent tout seuls (auto→auto_mono, flotte→flotte_auto, sinistre→sinistre…), corrigeables à la main (les corrections priment). Routage recalculé en direct (débouncé).
  - **Types critiques** ajoutés : `recouvrement`, `reglement`, `vip` → **flag rouge**, forcés en `pending_review` (validation Direction requise), pas d'Affaire. Badge 🔴 dans la table Direction. Prouvé : `recouvrement` → statut pending_review + critique:true.
- **Répertoire destinataires** : `prisma/seed.ts` crée 1 destinataire/défaut par département (`<code>@pilote.test`, non délivrable) — à remplacer par les vrais noms/emails.
- `web/.env` : `DATABASE_URL` (même Supabase) + `SESSION_SECRET` (git-ignoré, NON régénérable sans invalider les sessions).

## 🖥️ C — Répertoire par compagnie — LIVRÉ le 2026-07-04
- Modèles `Compagnie` + `ContactCompagnie` (schéma poussé `db push`). Seed : 9 compagnies (AXA, RMA, Sanlam, Sanad, Atlanta, Wafa Assurance, MATU, MAMDA, Autres) × 12 services métier = 108 contacts (`<service>@<compagnie>.pilote.test`, à remplacer par les vrais).
- Contact clé par `serviceCode` = code de `Departement` → réutilise le routage interne. `resoudreRoutage(tenantId, type, sousType, compagnieId?)` : si compagnie choisie ET contact pour ce service → il PRIME (source=`compagnie`), sinon interne.
- Injection Cabinet : select **« Compagnie concernée »** (défaut « Interne (réseau) »). Aperçu montre la source (interne/compagnie). Prouvé : sinistre+flotte_auto+AXA → `sinistres_auto@axa.pilote.test`.
- Écran Direction **`/direction/repertoire`** : compagnies + contacts + services internes (lien nav ajouté).

## 🖥️ D — Validation & envoi Direction — LIVRÉ le 2026-07-05
- `ReponseAuto` enrichi (`objet`, `destinataireNom`, `destinataireEmail`, `envoyeLe`) — schéma poussé. Les brouillons stockent objet+destinataire séparés (contenu = corps seul).
- Écran **`/direction/envois`** (onglet nav) : brouillons éditables, **critiques 🔴 en tête**, KPI (à valider / validées / envoyées). Actions serveur (`web/src/app/direction/actions.ts`, réservées rôle direction) : **Enregistrer**, **Valider**, **Transférer** (= éditer le destinataire), **Envoyer**, **Rejeter**. Multi-boutons via `formAction`.
- **Envoyer** : marque `statut=envoye` + `envoyeLe` + `EmailTraite.emailEnvoyeLe`. Prouvé end-to-end (303 → statut envoye). ⚠️ **Vrai envoi Gmail = TODO** (commentaire `TODO(Gmail)` dans `envoyerReponse`) : à brancher dès les credentials OAuth Google fournis. Cf [[courtage-pilot-credentials-needed]].

## 🖥️ F — Origine du flux + statut de la demande — LIVRÉ le 2026-07-05
- **Source du flux aujourd'hui = 100 % MANUEL** (l'écran Cabinet, on écrit/colle). Cible : ingestion Gmail auto, routée par expéditeur (besoin OAuth Google, cf [[courtage-pilot-credentials-needed]]).
- `EmailTraite` : `origineFlux` (client | compagnie | interne — clé du futur routage par expéditeur), `statutDemande` (nouveau | en_cours | pieces_a_ajouter | finalise), `referenceDossier` (n° attestation/sinistre pour regrouper une demande). Schéma poussé.
- Injection Cabinet : select **« Origine du flux »**. Flux Direction : colonnes Origine + Réf. dossier + **Statut demande éditable inline** (server action `updateStatutDemande`), + **filtre par origine** (chips). Prouvé end-to-end.

## 🖥️ Rôles + Leads + Dashboard + Dérogations — LIVRÉ le 2026-07-05 (⚠️ rôles REMPLACÉS le 2026-07-19, voir plus bas)
- **5 rôles** (`web/src/lib/roles.ts`, capacités) : collaborateur < responsable_cabinet < animateur < responsable_reseau < admin. `can(role,cap)`, `estRoleCabinet/Reseau`, `homePath`. Login multi-rôles (Espace cabinet / Espace réseau ; **admin discret** via `/login?acces=admin`, invisible des users). Gardes en layout + par page (capabilities). **Matrice d'accès testée** (chaque rôle voit exactement son périmètre).
- **Module commercial** `/cabinet/leads` : création lead/prospect, pipeline (dans_le_pipe→en_negociation→realise/perdu), relances, `realise`→crée une `Conversion` (alimente le CA). KPI pipe/réalisés/perdus.
- **Dashboard réseau** `/direction/dashboard` (animateur/reseau/admin) : KPI (affaires réalisées, opportunités dans le pipe, réclamations résolues + taux, CA réalisé) + **graphes** (CA par filière, CA par section prospects/existants, pipeline par statut, affaires par type, **comparaison des cabinets**). Composant maison `BarList` (SSR, sans lib).
- **E — Dérogations** (`Derogation` par cabinet, schéma poussé) : écran `/direction/admin` (admin only) accorde/retire. Cabinet dérogé → injection **non critique** auto-**envoyée** (`validePar=derogation`) ; **critique reste en validation**. Prouvé end-to-end.

## 🖥️ Répertoire éditable + build prod — LIVRÉ le 2026-07-06
- **Répertoire éditable** `/direction/repertoire` (capacité `repertoire` = responsable_reseau/admin) : sélection compagnie → ajouter/éditer/activer-désactiver ses contacts ; éditer les emails des **services internes**. Actions dans `web/src/app/direction/repertoire/actions.ts`. Remplace les 108 placeholders au fil de l'eau (désactiver les faux). Prouvé end-to-end.
- **Build de production OK** : `cd web && npm run build` → 12 routes compilées, types valides, **Vercel-ready**.

## 🔌 Connexion Google (Gmail + Drive) — ✅ OPÉRATIONNELLE (2026-07-11)
- **État** : `GOOGLE_CLIENT_ID` / `SECRET` / `REFRESH_TOKEN` / `GMAIL_ADDRESS` (= `diamancia.or@gmail.com`) dans `web/.env`. Jeton vérifié : 3 scopes accordés, envoi réel prouvé.
- **Piège vécu** : `Erreur 400 flowName=GeneralOAuthFlow` (sans `redirect_uri_mismatch`) = souci écran de consentement / mauvais compte → vérifier Audience en mode **Test** + testeur ajouté, puis rejouer l'URL du script dans une **fenêtre privée** connectée au SEUL bon compte.
- **Outil** : `cd web && npm run gmail:auth` (`web/scripts/gmail-auth.mjs`) — flux OAuth loopback (127.0.0.1:53682), **écrit `GOOGLE_REFRESH_TOKEN` tout seul** dans `web/.env`. Scopes demandés : `gmail.readonly` + `gmail.send` + `drive.file`. Vérif : script `fetch` token+profil Gmail (ne pas afficher les secrets).
- **PIÈGES rencontrés (résolus)** : (1) valeurs collées sans `NOM=` → il faut `GOOGLE_CLIENT_ID=...` ; (2) refresh token du Playground SANS « use your own credentials » → `unauthorized_client` ; (3) **Écran de consentement passé en « Production »** bloque le scope Gmail restreint → **rester en « Test » (Externe) + ajouter diamancia.or@gmail.com en utilisateur test** ; (4) « Interne » indispo car compte @gmail.com perso (pas Workspace).
- ⚠️ **Caveat mode Test** : les refresh tokens d'une app non vérifiée en Test **expirent après 7 jours** → pour un vrai run continu, prévoir vérification Google OU compte Workspace. OK pour piloter maintenant.
- **APIs à activer dans le projet Google Cloud** : **Gmail API** (fait ?) + **Google Drive API** (à activer pour l'archivage).

## 🔴 État au 2026-07-17/19 — dernières livraisons (tout vérifié live)

**Réception Gmail (entrants)** : `web/src/lib/gmail-read.ts` (liste/lit les mails, HTML→texte) +
`web/src/lib/ingest.ts` (`ingererMails` : skip déjà-vus → qualifier → router → `EmailTraite` + brouillon
`ReponseAuto` ; `origineFlux` déduit du domaine expéditeur). Écran `/direction/reception` : bouton
« Relever maintenant » (date + max). Relevé planifié = pas encore (manuel pour l'instant).

**Login à 2 étapes** : `/login` = rôles réseau nominatifs + UN bouton « Cabinets par ville ▸ » →
liste des villes (Casablanca, Driouch, Marrakech×2, Nador×2, Oujda×2, Rabat, Tanger) → clic ville =
session cabinet (`loginCabinet`). Admin discret via `?acces=admin`. Couleurs PASTEL par rôle.

**10 vrais cabinets** importés de `config/cabinets.json` (nom = démarcheur, ville), « Démo » éliminé partout.

**Serveur local** : fichier **`Lancer-courtage-pilot.bat`** à la racine (double-clic → fenêtre à laisser
ouverte → http://localhost:3001/login). Résout le « localhost ne marche pas ».

**Dashboard cabinet façon maquette** : espace `/cabinet/*` ET `/direction/*` passés en **barre latérale
gauche** (`Sidebar.tsx`, `.app-shell`). Accueils unifiés avec **indicateurs de tête** (`IndicateursTete` :
🎯 TRO · 💰 CA du mois · 📊 croissance vs an dernier en nb + %, mois complets N vs N-1, `lib/indicateurs.ts`)
+ 3 cartes-modules avec mini-chiffres + tableau « Prospects-clés ». Page `/cabinet/clients` = leads « réalisé ».

**Graphiques** : `Charts.tsx` complété — `Donut` (camembert), `Histogram`, **`LineChart`** (courbe),
**`Gauge`** (jauge objectif), `topNplusAutres` (règle : camembert ≤ 3-4 parts + « Autres »).
Aperçu branché sur l'accueil cabinet (jauge objectif annuel, commissions/mois, top produits).

**Top cabinets** `/direction/performance` : classement par CA sur **filières cochables** (inclure/exclure,
9 filières) + filtre campagne + 4 vues (filière / produit / évolution / TRO) + podium 🥇🥈🥉. Objectifs lus
de `config/cabinets.json` (`lib/objectifs.ts`, simulés 2026). TRO limité aux 3 groupes Auto/Dommage/Personne.

**6 RÔLES (chaîne de supervision, remplace les 5 anciens — 2026-07-19)** :
`charge_clientele` < `responsable_cabinet` < `animateur_commercial` < `responsable_reseau` <
`directeur_commercial` < `admin`. Chacun affecte des tâches au niveau JUSTE en dessous ; directeur/admin
→ à n'importe qui (`rolesSubordonnes`). DB migrée avec backup (`backups/backup-users-avant-6roles-*.json`).
Seul l'admin crée les comptes ; le directeur a `habilitations` (délègue/approuve).

**Module Tâches & rapports** (`/direction/taches` + `/cabinet/taches`, table `Tache`) : affecter (titre,
catégorie 🗣️📞🚗📣📅, priorité, échéance, lieu, cabinet), démarrer, **clôturer avec compte-rendu
OBLIGATOIRE** (seul l'assigné), annuler (seul le créateur). **Chaîne de rapports** : stats par supervisé
(ouvertes / clôturées / dernier rapport) + « Détails ▸ » = tout son historique + comptes-rendus.
Réunion + échéance → lien « 📅 Ajouter à Google Calendar » (pré-rempli, sans OAuth).

**Signaux & tâches AUTO** (`lib/signaux.ts`) : compare le CA par cabinet sur MOIS COMPLETS N vs N-1.
Baisse ≥10 % → tâche auto « Entretien à programmer » au **responsable réseau** ; ≥20 % → **directeur**
(priorité haute). Panneau « 🚨 Signaux » sur la page Tâches (rôles réseau), génération idempotente.
À la clôture d'une tâche auto : **actions correctives à cocher** (`lib/actions-correctives.ts` : relance
inactifs, visites courtoisie, emailing promo, focus reco, accent opération, promo produit) → chaque case
= tâche de suivi (J+14, haute) pour l'équipe du cabinet concerné.

**Historique FICTIF** (demandé par le porteur pour tester les signaux) : `web/scripts/seed-historique-demo.mjs`
→ 361 affaires 2025-2026 marquées `campagne='historique_demo'`. Profils : Rabat en forte baisse (−44 %),
Oujda −14 %, Tanger +22 %… **Purge en un coup** : `node --env-file=.env scripts/seed-historique-demo.mjs --purge`.

## 🎯 PROCHAINE ÉTAPE
1. **Vue KANBAN** du module Tâches (choisie par le porteur) : colonnes À faire / En cours / Clôturé.
2. Automatiser le relevé Gmail (aujourd'hui bouton manuel « Relever maintenant »).
3. Page **Rapports & analytiques** dédiée (cases à cocher d'indicateurs + choix du type de graphe +
   période) — les briques (courbe, jauge, top3+Autres) sont prêtes ; entrée sidebar encore « bientôt ».
4. Vraies données : adresses répertoire (109 placeholders `@…pilote.test`), objectifs réels 2026,
   vrais chiffres à la place de l'historique fictif (le purger à ce moment-là).
5. Barème **Incendie par tranches** de prime (20→12 %) au lieu du taux fixe 20 %.
6. Archivage Drive (scope `drive.file` déjà accordé). Comptes `responsable_cabinet` à créer via Admin.
- **Déploiement Vercel** (quand prêt) : **Root Directory = `web`** + « Include files outside root directory » ; env `DATABASE_URL` + `SESSION_SECRET` (+ `GOOGLE_*`) ; ⚠️ prod = Supabase **Transaction pooler** (6543, `?pgbouncer=true&connection_limit=1`) ; autoriser le connecteur Vercel dans claude.ai.

## Notes
- Emails fictifs en `@pilote.test` (non délivrables) — le pilote n'écrit jamais à de vrais gens.
- Vercel : autoriser le connecteur dans réglages claude.ai avant déploiement (pas requis pour coder en local).

## Commandes utiles
- **Lancer l'appli (porteur)** : double-clic sur **`Lancer-courtage-pilot.bat`** (racine du projet),
  laisser la fenêtre ouverte → http://localhost:3001/login. (À défaut : `cd web` puis `npm run dev`.)
  ⚠️ Si Claude lance le serveur, il meurt à la fin de sa session → « localhost ne marche pas ».
- Historique fictif : `cd web && node --env-file=.env scripts/seed-historique-demo.mjs` (créer) / `--purge` (tout retirer).
- `cd web && npm run build` — build de prod (⚠️ **arrêter le serveur dev avant** : EPERM Windows, la dll Prisma est verrouillée).
- `cd web && npm run typecheck` — vérif types front. `npm run gmail:auth` — renouvelle le jeton Google.
- `npm test` — 37 tests (backend). `npm run typecheck` — types backend.
- `npm run demo:persist` — rejoue la chaîne end-to-end sur Supabase.
- `npm run prisma:seed` — recharge tenant + départements + routage.
- Schéma modifié ? `cd web && node scripts/sync-schema.mjs && npx prisma db push && npx prisma generate` (serveur arrêté).

## 🧭 Rituel de fin de session (pour le porteur)
1. Dire à Claude : « **mets à jour le contexte** » → il met à jour ce fichier + sa mémoire.
2. `/compact` si on continue le même sujet · `/clear` si on change de sujet ou on reprend un autre jour.
3. Après `/clear`, coller :
   « Projet courtage-pilot. Lis CONTEXT.md + ta mémoire. Je ne suis pas informaticien,
   réponses adaptées, on travaille en équipe. Aujourd'hui je veux : … »
