# courtage-pilot

Voir `CLAUDE.md` pour le contexte complet (Claude Code le lit automatiquement).

## Démarrage

```bash
npm install
cp .env.example .env      # remplir les cles Google Cloud + Anthropic
npx prisma migrate dev    # requiert un Postgres accessible via DATABASE_URL
npm run dev               # serveur Fastify
```

Le squelette applicatif tourne **sans infra externe** pour tout ce qui ne
touche ni la DB ni Gmail : voir `npm run dry-run` et `npm test` ci-dessous.

## Scripts

| Script | Rôle |
|---|---|
| `npm run dry-run` | Pipeline complet sur les fixtures, **aucune écriture** (classifieur heuristique offline) |
| `npm run dry-run -- --live` | Idem mais vraie classification Claude (requiert `ANTHROPIC_API_KEY`) |
| `npm test` | Tests unitaires (classification, routage, pipeline, client Claude mocké) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run dev` | Serveur Fastify (POST `/classify`, GET `/health`) |
| `npm run worker` | Worker BullMQ (consomme la file `email-processing`) — requiert Redis + Postgres |
| `npm run build` | Compilation vers `dist/` |

## Structure

```
config/                cabinets.json, routing_matrix.json, caps.json
fixtures/              exemples mails (source des tests)
prisma/                schema.prisma (DB multi-tenant)
docs/                  guide debutant progressif (.docx)
src/
  domain/types.ts      types metier (7 types + non_identifie)
  config/              chargement env + fichiers JSON de config
  classification/      prompt, client Claude (JSON strict), stub offline, seuil de confiance
  routing/             routage (type, sous_type) -> departement depuis routing_matrix.json
  pipeline/            orchestration pure classification -> seuil -> routage
  persistence/         repository (interface + impl Prisma + impl in-memory) + mapping ProcessedEmail
  queue/               file BullMQ + worker (handler pur testable sans Redis)
  gmail/               pipeline Gmail (OAuth2 + Pub/Sub) — squelette, requiert credentials
  fixtures/            echantillon de mails structure (derive de fixtures/)
  cli/dry-run.ts       entree du mode --dry-run
  cli/worker.ts        entree du worker BullMQ
  server.ts            serveur Fastify
tests/                 vitest
```

## État d'avancement (README TODO)

1. ✅ Init projet Node/TS/Fastify + `.env.example`
2. ✅ Couche Prisma : client généré + repository (Prisma/in-memory) + persistance branchée derrière le pipeline. Reste à lancer `prisma migrate` avec un Postgres réel.
3. ✅ Couche classification (Claude API, sortie JSON stricte) + tests mockés + stub offline
4. ✅ Couche routage depuis `config/routing_matrix.json` + tests
5. 🟡 Pipeline Gmail (OAuth2 + Pub/Sub) : squelette `src/gmail/` — requiert app OAuth Google + Pub/Sub
6. ✅ Mode `--dry-run`

**Persistance & worker (priorité n°1, livré) :** `src/persistence/` = repository (source de vérité
Postgres) avec deux impls — `PrismaRepository` (prod) et `InMemoryRepository` (tests). `src/queue/`
= file BullMQ + worker ; `handleEmailJob()` (classification → seuil → routage → écriture) est
extrait pour être testé **sans Redis ni DB**. Idempotence sur `(tenantId, gmailMessageId)` ;
une `Affaire` est créée pour les types `sinistre`/`reclamation`/`souscription` routés.

**Décisions techniques du scaffold** (voir aussi `CLAUDE.md`) :
- Classification : `output_config.format` (JSON schema strict) sur `claude-opus-4-8`. Le seuil
  de confiance (`CLASSIFICATION_CONFIDENCE_THRESHOLD`, défaut 0.80) est appliqué **côté code** :
  en dessous, le type est ramené à `non_identifie` → `pending_review`, jamais écrit direct en DB.
- Routage : match exact `(type, sous_type)` sinon fallback `(type, "defaut")`.
- Le pipeline (`src/pipeline`) est **pur** : aucune écriture DB/Sheets/Drive. La persistance
  Postgres, l'archivage Drive et le miroir Sheet restent à brancher derrière `processEmail()`.

## Prochaines étapes (non incluses dans ce scaffold)
- Persistance Postgres derrière `processEmail()` (worker BullMQ) + migration réelle.
- Implémentation live de `src/gmail/` (googleapis) : `users.watch`, `history.list`, `messages.get`.
- Miroir Google Sheet (cosmétique) + archivage Drive.
- Calcul des gestes commerciaux depuis `config/caps.json` (plafonds par branche, classement K1/K2/K3).
"# courtage-pilot" 
