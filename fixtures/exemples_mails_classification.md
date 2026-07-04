# Exemples de mails classifiés — fixtures pour tests de classification

Chaque exemple = 1 mail reformulé/nettoyé (chaîne de citations imbriquées supprimée) à partir d'un cas réel, avec le type attendu et les champs à extraire. À utiliser comme fixtures de test unitaire pour la classification Claude.

---

## 1. `souscription`

**Objet** : Demande de Rabais — cotation AT révisable — AMED DENTAL

**Corps** :
> Bonjour,
> Je vous prie d'intervenir pour avoir une offre favorable pour le contrat révisable remplaçant le 1er contrat (forfaitaire).
> Un taux similaire à celui accordé aux autres sociétés du même groupe et faisant la même activité (1.50%) sera validé par le client.
> Le client a payé en 2020 un total de prime de 200 000 DHS, et son activité ne cesse de se développer dans diverses villes du Maroc.
> Cordialement.

**Champs à extraire** : cabinet expéditeur, client final (AMED DENTAL), type contrat (AT révisable), taux demandé (1.50%), prime historique (200 000 DHS), statut (demande en cours de négociation).

---

## 2. `souscription` (variante — nouvelle affaire)

**Objet** : Demande de devis — RC Professionnelle médicale

**Corps** :
> Bonjour,
> Suite à notre entretien téléphonique, je vous communique les renseignements pour la caravane médicale de la mission NKOB 2019.
> Nombre de praticiens concernés : 8 médecins et chirurgiens-dentistes français.
> Merci de me communiquer votre offre.

**Champs à extraire** : cabinet expéditeur, type produit (RC Pro médicale), nombre d'assurés (8), contexte (mission ponctuelle), statut (devis à établir).

---

## 3. `geste_commercial`

**Objet** : Panne du 01/09/2020 — Assuré STE CDVI — VHL Volvo S90 — Police RMA 5740 79315000004

**Corps** :
> Bonjour,
> Notre assuré a besoin d'une prolongation du véhicule de remplacement de 3 jours supplémentaires, son véhicule n'étant pas encore réparé.
> RMA Assistance attend votre accord pour ce geste commercial.
> Merci de marquer votre accord pour l'octroi de cette prolongation.

**Champs à extraire** : cabinet, client (STE CDVI), police, type de geste (prolongation VHR), durée demandée (3 jours), classement K du client (à récupérer via `cabinets.json`), validation auto ou escalade selon plafond.

---

## 4. `geste_commercial` (variante — via statistiques)

**Objet** : STAT MULT ET AT : GESTE CO — 3 jours — Demande de prolongation durée véhicule de remplacement Sté NORD USINAGE

**Corps** :
> Bonjour,
> Je te prie d'accorder cette sollicitation de geste commercial en provenance de notre agent, une affaire en mono.
> Client Gérant de Sté NORD USINAGE, plusieurs risques en portefeuille (Auto, AT, MRP, MRH).
> Merci pour ton retour.

**Champs à extraire** : cabinet, client (NORD USINAGE), type geste (prolongation VHR 3 jours), contexte (client multi-produits), portefeuille du client.

---

## 5. `sinistre`

**Objet** : Sté GEMAP INTERNATIONAL — Police N° 6566.793.18.000004 — Réf N° 65667012019630440 — Sinistre du 06/03/2019

**Corps (résumé)** :
> Déclaration et suivi d'un dossier sinistre entreprise, échanges avec le service investigation sur les pièces manquantes et l'avancement du dossier.

**Champs à extraire** : cabinet, client (GEMAP INTERNATIONAL), n° police, n° référence sinistre, date sinistre, statut dossier (en investigation).

---

## 6. `reclamation`

**Objet** : Sté Transport Ennasr — Déclaration sinistre Automobile Camions Mle 33492-A-14 / Mle 65193-A-07

**Corps (résumé)** :
> Le cabinet conteste le rejet de deux dossiers sinistres motivé par "déclaration tardive", en l'absence de PV de Gendarmerie (document difficile à obtenir dans les délais). Argumentaire : le client représente 514 KDH de prime annuelle (Flotte Auto, AT, RC Marchandise), risque de perte du client en pleine période de renouvellement. Demande d'un accord exceptionnel pour l'ouverture des deux dossiers.

**Champs à extraire** : cabinet, client (Transport Ennasr), motif de la réclamation (rejet contesté), enjeu commercial (514 KDH prime annuelle), demande (accord exceptionnel), statut (escalade en cours).

*Note : distinction avec `sinistre` — ici l'objet du mail n'est pas la déclaration initiale mais la **contestation d'une décision** de la compagnie sur un dossier déjà traité.*

---

## 7. `synergie_leads`

**Objet** : Sim Crescendo — Rivaltech

**Corps (résumé)** :
> Transmission d'un lead : société Rivaltech, contact Bahar Oussama (téléphone fourni), intéressée par un placement de 2 000 000 DH sur le produit d'épargne CRESCENDO. Affaire apportée par une chargée de clientèle bancaire (synergie bancassurance). Relance en cours car le client est lui-même relancé par la banque.

**Champs à extraire** : prospect (Rivaltech), contact + téléphone, apporteur (nom + agence bancaire d'origine), produit visé (CRESCENDO), montant potentiel (2M DH), statut (relance en cours), CA potentiel.

---

## 8. `action_commerciale`

**Objet** : Compte-rendu visite prospect — Thyssenkrupp Maroc

**Corps (résumé)** :
> Le cabinet transmet le compte-rendu d'une réunion tenue avec un prospect industriel (Thyssenkrupp Maroc), intéressé et en cours d'installation sur un parc industriel. Demande une visite de risque suivie d'une réunion de travail, propose une date d'accompagnement la semaine suivante.

**Champs à extraire** : cabinet, prospect (Thyssenkrupp Maroc), type d'action (visite terrain + accompagnement), date proposée, secteur d'activité du prospect, statut (RDV à planifier).

---

## Récapitulatif couverture

| Type | Exemples disponibles |
|---|---|
| `souscription` | 4 (dont 2 ci-dessus) |
| `geste_commercial` | 2 (ci-dessus) |
| `sinistre` | 2+ (dont GEMAP ci-dessus, LAMHAOUCHI, PROCHILABO) |
| `reclamation` | 1 (ci-dessus) — à enrichir si possible, un seul cas est limite pour bien calibrer la classification |
| `synergie_leads` | 1 (ci-dessus) — idem, un seul cas est un minimum |
| `action_commerciale` | 1 (ci-dessus) + fixtures secondaires (canevas AL MOURTADAH, campagne ORUS) |
| `reporting_branche` | 1 (transmission stats MULT/AT, voir thread NORD USINAGE ci-dessus point 4) |

**Recommandation** : `reclamation` et `synergie_leads` n'ont qu'un seul exemple chacun — risque de sur-ajustement de la classification sur un cas particulier. Si tu as 1-2 exemples supplémentaires de ces deux types, ça sécurise la classification avant mise en prod.
