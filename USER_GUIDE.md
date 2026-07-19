# Guide utilisateur — courtage-pilot

> Ce guide explique comment **utiliser l'application**, écran par écran.
> Aucune connaissance informatique n'est nécessaire. Aucune ligne de code ici.
> Dernière mise à jour : **19 juillet 2026**.

---

## 1. À quoi sert l'application ?

**courtage-pilot** est un outil de **supervision commerciale** pour un réseau
d'intermédiaires d'assurance (une Direction qui pilote plusieurs cabinets).

Elle sert à :

- **Faire remonter les demandes** des cabinets (réclamations, sinistres, souscriptions,
  gestes commerciaux…) de façon organisée, et **recevoir les mails automatiquement** ;
- **Qualifier automatiquement** chaque demande (l'appli devine le type et le produit) ;
- **Router** la demande vers le bon service / la bonne compagnie, avec un **e-mail déjà préparé** ;
- **Valider et envoyer** ces e-mails depuis la Direction ;
- **Suivre les prospects** (pipeline commercial) et les **commissions d'apport** de chacun ;
- **Mesurer l'activité** : tableaux de bord, classement des cabinets, objectifs (TRO) ;
- **Superviser les équipes** : affecter des tâches le long de la hiérarchie, avec
  comptes-rendus d'entretien — et des **alertes automatiques** quand les chiffres baissent.

---

## 2. Démarrer et se connecter

### 🟢 Démarrer l'application (en test local)

1. Double-cliquez sur le fichier **`Lancer-courtage-pilot.bat`** (à la racine du projet).
2. Une fenêtre noire s'ouvre : attendez le message **`✓ Ready`** (10-15 secondes).
3. **Laissez cette fenêtre ouverte** tant que vous utilisez l'appli.
4. Ouvrez votre navigateur sur **http://localhost:3001/login**.
5. Pour tout arrêter : fermez la fenêtre noire.

### 🔑 Se connecter (pas de mot de passe en version pilote)

La page de connexion fonctionne en **deux étapes** :

**Étape 1 — Qui êtes-vous ?** Un bouton pastel par personne du réseau :
- 💜 **Directeur commercial**
- 🌸 **Responsable réseau**
- 🟢 **Animateur commercial**
- 🔵 **Cabinets par ville ▸** ← pour les équipes en cabinet

**Étape 2 — (si vous avez cliqué « Cabinets par ville »)** : la liste des **villes**
s'affiche (Casablanca, Driouch, Marrakech, Nador, Oujda, Rabat, Tanger…). Cliquez sur
votre ville → vous entrez dans l'espace de votre cabinet. Le lien **◂ Retour** ramène à l'étape 1.

> 💡 **L'Administrateur** ne s'affiche pas par défaut (accès discret réservé).
> 🌙 **Mode nuit / jour** : le bouton lune/soleil en haut change le thème de toute l'appli.
> 🚪 **Se déconnecter** : bouton **« Quitter »** en bas de la barre latérale.

---

## 3. Qui voit quoi ? (les 6 rôles et la chaîne de supervision)

La hiérarchie va du haut vers le bas — **chacun supervise le niveau juste en dessous**
(et peut lui affecter des tâches) :

| Rôle | Espace | Peut faire… |
|---|---|---|
| **Administrateur** | Les deux | Tout + **créer les comptes** + technique |
| **Directeur commercial** | Réseau | Voit tout, **délègue les droits**, valide, commissions, dérogations — peut affecter une tâche à **n'importe qui** |
| **Responsable réseau** | Réseau | Vue réseau + **valider/envoyer** + **répertoire** — supervise l'animateur |
| **Animateur commercial** | Réseau | Vue réseau + tableaux de bord — supervise les responsables de cabinet |
| **Responsable cabinet** | Cabinet | Pilote son cabinet — supervise ses chargés de clientèle |
| **Chargé de clientèle** | Cabinet | Injecte des demandes, gère ses prospects et ses commissions |

> 🔐 **Demander un droit en plus** : en bas de chaque page, la barre
> **« Demander une autorisation »** envoie votre demande au Directeur / à l'Admin,
> qui l'approuve ou la refuse.

---

## 4. Espace cabinet — écran par écran

La navigation est dans la **barre latérale gauche** : Tableau de bord ·
Tâches & rapports · Gestion prospects · Gestion clients · Finances & commissions
(+ Rapports & analytiques et Paramètres, *bientôt*).

### 4.1 — Tableau de bord (l'accueil)

Dès l'ouverture, **vos chiffres en un coup d'œil** :

- **3 indicateurs de tête** : 🎯 **TRO** (taux d'atteinte de votre objectif annuel) ·
  💰 **CA du mois** · 📊 **Croissance vs l'an dernier** (en nombre d'affaires et en %,
  flèche verte ▲ ou rouge ▼) ;
- **4 indicateurs d'activité** : CA prévisionnel, taux de conversion, leads actifs,
  commissions du mois ;
- **3 grandes cartes-modules** illustrées (avec un mini-chiffre) qui mènent directement à :
  **Saisie & qualification** (injecter une demande) · **Pipeline commercial** ·
  **Performance & commissions** ;
- **3 graphiques** : jauge de l'objectif annuel · courbe des commissions par mois ·
  camembert des top produits ;
- Le tableau des **prospects-clés à haut potentiel** (nom, type de risque, prime
  potentielle, statut, prochaine action).

> Les chiffres démarrent souvent à **0** : ils se remplissent au fur et à mesure
> que vous créez des prospects et enregistrez des affaires. C'est voulu.

### 4.2 — Tâches & rapports

Vos tâches reçues et, si vous êtes responsable de cabinet, celles de votre équipe.
(Fonctionnement détaillé au **§ 6**.)

### 4.3 — Gestion prospects (le pipeline)

- **Créer un lead** : nom, contact, téléphone, produit visé, montant potentiel, type
  (nouveau / client existant) et **source** (recommandation client, Instagram, LinkedIn,
  groupe AFMA, prospection terrain…).
- **La liste des sources est configurable** : le bouton « + Ajouter » est réservé aux
  personnes ayant le droit « gérer les listes » (demandez-le via la barre d'autorisation).
- **Filtrer par source** d'un clic.
- **Faire avancer** chaque lead : *dans le pipe → en négociation → réalisé / perdu*,
  et enregistrer des **relances** (appel, email, visite, WhatsApp).

### 4.4 — Gestion clients

Vos **prospects signés** : dès qu'un lead passe au statut **« réalisé »**, il apparaît
ici automatiquement (avec sa prime, sa source et sa date de signature).

### 4.5 — Finances & commissions

Vos **affaires apportées** et ce qu'elles vous rapportent :

- **Votre part de commission** s'affiche en haut (50 % par défaut, ou le taux
  personnalisé fixé par la Direction) ;
- **Enregistrer une affaire** : type (auto, flotte, maladie, MRP, AT, RC, TRC,
  RC décennale, MRH…), prime, campagne (Challenge AUTO, Risques divers…), statut ;
- La **commission est calculée automatiquement** : taux réel du produit × votre part × prime ;
- **Filtres** par cases à cocher (types d'affaires) + campagne, et **graphiques**
  (camembert par type, histogramme par campagne).

### 4.6 — Saisie & qualification (injection d'une demande)

Accessible depuis la **carte « Saisie & qualification »** de l'accueil :

1. **Décrire** : objet + message (copier-coller d'un mail client par exemple) ;
2. **L'appli propose toute seule** le type et le produit — **vous pouvez corriger**,
   votre choix prime toujours ;
3. **Compléter** : montant, n° d'attestation/dossier, client, origine du flux,
   compagnie concernée (AXA, RMA, Sanad…) ;
4. **Vérifier** le destinataire proposé et l'aperçu de l'e-mail ;
5. **Injecter** → la demande remonte à la Direction.

> 🔴 Les demandes **critiques** (recouvrement, règlement, VIP) passent **toujours**
> par la validation de la Direction — jamais d'envoi automatique.

---

## 5. Espace réseau (Direction) — écran par écran

Navigation dans la **barre latérale gauche** : Accueil · Tâches & rapports ·
Tableau de bord · Top cabinets · Réception auto · Flux · Apporteurs ·
Validation & envoi · Répertoire · Administration *(selon votre rôle)*.

### 5.1 — Accueil

Les **3 indicateurs de tête du réseau entier** (🎯 TRO global · 💰 CA du mois ·
📊 croissance vs an dernier) + les grandes cartes d'accès aux modules.

### 5.2 — Tâches & rapports (supervision des équipes)

Le cœur du pilotage humain — détaillé au **§ 6**. C'est ici qu'apparaissent aussi
les **🚨 signaux** (chiffres en baisse) et les **tâches automatiques**.

### 5.3 — Tableau de bord

KPI du réseau (affaires, pipe, réclamations et taux de résolution, CA) + graphiques :
CA par filière, CA nouveaux clients vs existants, pipeline, affaires par type,
**comparaison des cabinets**.

### 5.4 — Top cabinets (performance par filière)

Le **classement des cabinets** selon VOS priorités :

- **Cochez les filières qui comptent** (Automobile, AT, RC, Risques divers,
  Incendie/RT, Santé, Transport, Construction, Vie/Épargne) — décochez le reste ;
- Filtrez par **campagne** si besoin ;
- Choisissez l'angle : **Par filière** · **Par produit** · **Évolution** (courbes
  mois par mois) · **TRO** (jauges d'objectifs) ;
- Le **podium 🥇🥈🥉** montre les 3 meilleurs, le tableau détaille tous les cabinets.

### 5.5 — Réception auto (mails entrants)

Bouton **« Relever maintenant »** : l'appli lit la boîte Gmail du réseau, classe chaque
mail (type + produit), détermine son **origine** (client / compagnie / interne) d'après
l'expéditeur, et prépare un brouillon de réponse. Choisissez la date de départ et le
nombre maximum pour ne pas avaler l'historique.

### 5.6 — Flux (la table de contrôle)

Tout ce qui remonte des cabinets et des mails : type, cabinet, origine, référence
dossier, **statut modifiable en ligne** (*nouveau → en cours → pièces à ajouter →
finalisé*), filtres par origine, dossiers **🔴 critiques** signalés.

### 5.7 — Apporteurs (commissions du réseau)

La liste des **apporteurs d'affaires du réseau** : portefeuille (nombre d'affaires,
primes), **part de commission modifiable** par apporteur (droit « commissions »,
Directeur/Admin), commission totale calculée, graphiques + détail affaire par affaire.

### 5.8 — Validation & envoi

Relire, corriger et **envoyer réellement** les réponses préparées (critiques 🔴 en tête).
Boutons : Enregistrer · Valider · Transférer (changer le destinataire) · **Envoyer** ✉️ · Rejeter.

> ✉️ **Envoi réel vs simulé** : une vraie adresse → l'e-mail part pour de bon ;
> une adresse en **`@pilote.test`** (démonstration) → l'envoi est **simulé**, rien ne part.
> En cas d'erreur (autorisation Google expirée…), un message rouge l'explique et
> la réponse **n'est pas perdue**.

### 5.9 — Répertoire

Le carnet d'adresses du routage : contacts **par compagnie** + **services internes**,
tous modifiables. C'est ici qu'on remplace les adresses de démonstration par les vraies.

### 5.10 — Administration *(Directeur commercial et Admin)*

- **Créer / désactiver les comptes** (réservé à l'Administrateur) ;
- **Déléguer des droits** à une personne (gérer les listes, répertoire, valider,
  commissions, dashboard) et **approuver / refuser** les demandes d'autorisation ;
- **Dérogations d'envoi** par cabinet (les critiques restent toujours soumis à validation).

---

## 6. Le module « Tâches & rapports » (supervision des équipes)

### Affecter une tâche

Chaque superviseur affecte des tâches **au niveau juste en dessous** (le Directeur et
l'Admin peuvent affecter à n'importe qui) : titre, catégorie (🗣️ entretien, 📞 relance,
🚗 visite, 📣 campagne, 📅 réunion), priorité, **échéance**, **lieu** et cabinet concerné.

### Traiter et clôturer

La personne assignée voit la tâche dans **« Mes tâches »** : elle clique **▶ Démarrer**,
puis **✔ Clôturer…** — le **compte-rendu est obligatoire** (grandes lignes de
l'entretien, décisions, suites à donner). Le superviseur peut ensuite **lire le
compte-rendu** dans « Tâches que j'ai affectées ».

> 📅 Pour une **réunion** avec échéance, un lien **« Ajouter à Google Calendar »**
> ouvre votre agenda avec l'événement pré-rempli (titre, date, contenu, lieu).

### La chaîne de rapports

Le tableau **« Chaîne de rapports — mon équipe »** montre, pour chaque personne
supervisée : ses tâches ouvertes, ses clôturées et la date de son **dernier rapport**.
Le bouton **« Détails ▸ »** ouvre tout son historique de tâches et de comptes-rendus.

### 🚨 Les signaux et les tâches automatiques

L'appli **surveille les chiffres toute seule** : elle compare le CA de chaque cabinet
à la même période de l'an dernier (mois complets).

- **Baisse ≥ 10 %** → tâche automatique « **Entretien à programmer** » chez le
  **Responsable réseau** ;
- **Baisse ≥ 20 %** → tâche **priorité haute** chez le **Directeur commercial** ;
- Le panneau rouge **« 🚨 Signaux »** liste les cabinets concernés avec les montants.

À la **clôture** d'une tâche automatique, une liste d'**actions correctives** s'affiche :
*relancer les clients inactifs · visites de courtoisie · campagne d'emailing promotionnelle ·
focus recommandation · accent sur l'opération en cours · pousser un produit spécifique*.
➡️ **Chaque action cochée devient automatiquement une tâche de suivi** (échéance 14 jours)
pour l'équipe du cabinet concerné. La boucle est bouclée.

---

## 7. Notions importantes à retenir

- **TRO** = Taux de Réalisation des Objectifs (réalisé ÷ objectif annuel).
- **Critique 🔴** = passe toujours par la validation de la Direction.
- **`@pilote.test`** = adresse factice → envoi **simulé** (rien ne part vraiment).
- **Origine du flux** = d'où vient la demande (**client**, **compagnie**, **interne**).
- **Dérogation** = permission d'envoyer sans validation (sauf critiques).
- **Compte nominatif** = un compte à votre nom : nécessaire pour les tâches, les
  délégations et le suivi individuel des commissions.
- ⚠️ **Historique fictif** : des chiffres 2025-2026 **simulés** sont chargés pour tester
  les signaux et les graphiques (c'est pour ça que Rabat apparaît « en baisse »).
  Ils seront retirés d'un coup à l'arrivée des vrais chiffres.

---

## 8. Questions fréquentes

**« localhost ne marche pas. »**
Le serveur n'est pas démarré : double-cliquez sur **`Lancer-courtage-pilot.bat`**,
attendez `✓ Ready`, laissez la fenêtre ouverte, puis rechargez la page (Ctrl+F5).

**Je ne vois pas certains menus (Envois, Répertoire, Administration…).**
Normal : chaque rôle ne voit que son périmètre (voir § 3). Reconnectez-vous avec
un rôle plus élevé si besoin.

**L'appli s'est trompée sur le type ou le produit d'une demande.**
Corrigez la proposition à la main dans l'écran d'injection : votre choix prime.

**J'ai cliqué « Envoyer » mais rien n'est parti.**
Destinataire en `@pilote.test` → envoi simulé (normal). Sinon, lisez le message rouge :
souvent l'autorisation Google est à renouveler (elle expire tous les **7 jours** en mode
test) — la commande est `cd web && npm run gmail:auth`.

**Je ne peux pas créer de tâche.**
Il faut être connecté avec un **compte nominatif** (à votre nom) et avoir quelqu'un
à superviser. Les comptes sont créés par l'Administrateur (écran Administration).

**Les chiffres de mon cabinet sont à zéro.**
Normal au démarrage : ils se remplissent quand vous créez des prospects, passez des
leads en « réalisé » et enregistrez des affaires.

---

*Ce guide décrit la version pilote. Certaines données (adresses `@pilote.test`,
objectifs 2026, historique 2025-2026) sont des exemples à remplacer par les vraies au fil de l'eau.*
