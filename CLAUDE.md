# courtage-pilot — Contexte projet

## Quoi

SaaS multi-tenant de gestion commerciale pour réseaux d'intermédiaires d'assurance (courtiers/agents/démarcheurs). Lit Gmail en continu, classifie/extrait les données des mails, route les affaires, calcule les KPI, archive sur Drive.

## Stack verrouillée — ne pas dévier sans discussion explicite

- **Backend** : Node.js + TypeScript + **Fastify** (pas Express)
- **DB** : PostgreSQL, **tenant_id sur toutes les tables métier**, non-null, index composé `(tenant_id, ...)`
- **ORM** : Prisma (schéma dans `prisma/schema.prisma`)
- **Queue async** : BullMQ + Redis
- **Google Sheet** : miroir cosmétique en lecture, **jamais source de vérité** — Postgres = source de vérité
- **Hébergement backend** : Railway ou Fly.io
- **Frontend** (phase 2) : Next.js + Vercel
- **Auth** : OAuth2 Google, par tenant (compte Google du client connecté, jamais mélangé)
- **IA classification** : Claude API, sortie JSON stricte

## Pourquoi ces choix (ne pas re-débattre)

- Postgres multi-tenant dès le départ car le porteur de projet est certain que ça va scaler au-delà de 20 clients — Sheets API seul s'effondre à cette échelle.
- Sheet gardé en miroir car les cabinets sont familiers avec Google Sheets — confort visuel, pas fonction critique.
- Fastify > Express pour validation JSON native et perf.

## Classification email — 7 types

`reporting_branche`, `synergie_leads`, `reclamation`, `sinistre`, `souscription`, `geste_commercial`, `action_commerciale` (+ `non_identifie` si confiance < 80%, jamais écrit direct en DB, va en `pending_review`).

Exemples fixtures : `fixtures/exemples_mails_classification.md` (1-2 par type, réels anonymisés).

## Distinction structurelle agent vs courtier (IMPORTANT)

- **Agent d'assurance** : 3 rôles typiques (agent prospection, responsable production, responsable sinistres)
- **Courtier d'assurance** : structure plus large — production et sinistres séparés par branche (Auto / Risques Divers) + commercial salarié avec commission d'apport

Cette distinction affecte le routage et la structure des contacts. Champ `type` sur `Cabinet` : `"agent" | "courtier" | "demarcheur"`.

## Gestes commerciaux — plafonds (config/caps.json)

3 classements client K1/K2/K3 (pas K4 — décision finale), taux base 20%/12%/5%, bonus fidélité +5pts si client ancien (≥5 ans) ET faiblement sinistré (≤1 sinistre/3ans). Plafonds par branche : Auto = min(10% prime nette, 2000 DH) ; MRP = 25% ; RC entreprise = 8%. Nouveaux clients : forfait fixe 400 DH en Auto si full option à l'entrée en relation (pas de %).

## KPI Dashboard — référentiel officiel à adopter

**Ne pas réinventer de formule de score.** Le "Guide de l'agent" (programme SIGMA Croissance, réseau RMA Watanya) définit un référentiel officiel : **3 dimensions, 10 indicateurs** :
1. Portefeuille (6 indicateurs mensuels) — ex: Taux d'atteinte objectifs CA = émissions CA / objectifs CA
2. Conquête/Fidélisation (2 indicateurs mensuels)
3. Effort commercial (2 indicateurs hebdomadaires)

`01_DASHBOARD` doit s'aligner sur ce référentiel plutôt que sur un score pondéré arbitraire. Détail complet dans le pptx source `GUIDE_DE_L_AGENT` (slides 94-98) si besoin de le reconsulter — pas encore extrait intégralement dans ce repo, à faire si nécessaire.

## Objectifs par cabinet

Structure réelle trouvée dans `Repartition_objectif_2021` (gabarit) et `Outil_8/8bis_objectifs_*` : ventilation par branche (Auto/Dommage/Personne), par devis vs affaires nouvelles, granularité hebdomadaire possible. `config/cabinets.json` contient des objectifs 2026 **simulés** sur ce modèle — à remplacer par les vrais chiffres dès disponibles.

## Fichier pilotage réel — structure confirmée

Format confirmé via `TDB_Casa_Sud_à_fin_fèvrier_2019.xls` : onglet "Détail" = une ligne par cabinet (Code intermédiaire, Intermédiaires, Région, Segment), colonnes par branche (Auto Mono, Auto Flottes, Risques entreprises, Part-Pro, Vie) × (année N-1, année N, %). Le parseur pilotage doit cibler cette structure.

## Outils de suivi terrain disponibles (non encore intégrés au schéma)

Fiches Excel existantes côté réseau, à considérer pour enrichir les modèles de données plus tard :
- Fiche entretien client entreprise → champs extraction `action_commerciale`
- Fiche suivi challenge → suivi campagnes (`ActionCommerciale`)
- Fichier prospects entreprises → base pour `synergie_leads`
- PA agence (plan d'actions) → référentiel actions
- Aide au diagnostic agence → logique de diagnostic santé cabinet

## Statut actuel

- ✅ `config/caps.json`, `config/cabinets.json`, `config/routing_matrix.json` — premiers jets
- ✅ `prisma/schema.prisma` — premier jet, à raffiner (manque modèles Reclamation détaillée, GesteCommercial dédié)
- ✅ `fixtures/exemples_mails_classification.md`
- 🔲 Pas encore de code applicatif (classification, routage, pipeline Gmail/Sheets/Drive) — à construire
- 🔲 Script d'init Google Sheet (7 onglets + formules dashboard)
- 🔲 Tests unitaires classification/routage
- 🔲 Mode `--dry-run`

## Style de travail du porteur de projet

- Préfère clarifier avant de coder (mais phase de clarification terminée pour le MVP — on peut avancer)
- Directe, attend que les questions ouvertes soient identifiées proactivement
- Veut un doc pédagogique progressif (`docs/`) — continuer à l'alimenter chapitre par chapitre au fil des livraisons
- Vision produit : SaaS commercialisable, pas juste outil interne — garder ça en tête dans les choix (ex: onboarding tenant, pas de valeur hardcodée)
