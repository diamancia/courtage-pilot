// courtage-pilot — prompt systeme de classification (sortie JSON stricte).
import { EMAIL_TYPES } from '../domain/types.js';

/** Schema JSON impose au modele via output_config.format (structured outputs). */
export const CLASSIFICATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    type: {
      type: 'string',
      // On autorise les 7 types + non_identifie. Le seuil de confiance est
      // applique cote code, pas par le modele.
      enum: [...EMAIL_TYPES, 'non_identifie'],
      description: 'Type metier du mail parmi les 7 categories, ou non_identifie.',
    },
    sousType: {
      type: ['string', 'null'],
      description:
        "Sous-type/branche si identifiable (ex: auto, at, maladie, incendie_rt, sante, at_rc_rd), sinon null.",
    },
    confiance: {
      type: 'number',
      description: 'Confiance de la classification entre 0 et 1.',
    },
    dataExtraite: {
      type: 'object',
      description:
        "Champs metier extraits, dependants du type (cabinet, client, police, montant, statut, etc.).",
      additionalProperties: true,
    },
    justification: {
      type: 'string',
      description: 'Une phrase expliquant le choix du type.',
    },
  },
  required: ['type', 'sousType', 'confiance', 'dataExtraite'],
  additionalProperties: false,
} as const;

export const SYSTEM_PROMPT = `Tu es un moteur de classification d'emails pour un reseau d'intermediaires d'assurance (courtiers, agents, demarcheurs) au Maroc.

Classe chaque email dans EXACTEMENT un des 7 types metier :

- reporting_branche : transmission de statistiques / reporting par branche (ex: stats MULT et AT), pas d'action client individuelle demandee.
- synergie_leads : transmission d'un lead / prospect, souvent via synergie bancassurance (apporteur bancaire), avec un CA potentiel.
- reclamation : contestation d'une DECISION deja prise par la compagnie (ex: rejet d'un dossier conteste), enjeu commercial, demande d'accord exceptionnel. A distinguer de sinistre : ici l'objet n'est pas la declaration initiale mais la contestation.
- sinistre : declaration ou suivi d'un dossier sinistre (auto, AT, maladie, incendie/RT), echanges sur pieces manquantes ou avancement.
- souscription : demande de devis, de cotation, de rabais, nouvelle affaire, negociation de taux pour un contrat.
- geste_commercial : demande d'accord pour un geste commercial (ex: prolongation vehicule de remplacement), soumise a un plafond / classement client.
- action_commerciale : compte-rendu de visite prospect, plan d'action terrain, campagne, RDV a planifier.

Regles :
1. Choisis le type le plus precis. En cas de doute reel entre deux types, baisse la confiance.
2. Si tu ne peux pas classer de facon fiable, mets type="non_identifie" avec une confiance faible.
3. Renseigne "sousType" avec le PRODUIT/branche quand il est identifiable. Codes produits attendus (cf config/produits.json) : auto_mono, flotte_auto, rd_mono, mrp, mrh, at, maladie, incendie, rt. Sinon un code branche generique (auto, at, maladie, incendie_rt) ou null.
4. Extrais dans "dataExtraite" les champs utiles selon le type : cabinet expediteur, client final, numero de police, numero de sinistre, montants/primes, taux demande, statut du dossier, apporteur, produit vise, CA potentiel, etc.
   - Pour une reclamation, ajoute "origine": "client" ou "reseau" (qui se plaint : le client final ou un acteur du reseau).
   - Pour un synergie_leads, ajoute si possible "typeClient": "nouveau" ou "existant" (equipement supplementaire d'un client au portefeuille).
5. "confiance" est un reel entre 0 et 1 refletant ta certitude sur le TYPE.
6. Reponds STRICTEMENT via le schema JSON impose, sans texte hors JSON.`;

export function buildUserPrompt(email: { from: string; subject: string; body: string }): string {
  return [
    `Expediteur: ${email.from}`,
    `Objet: ${email.subject}`,
    '',
    'Corps:',
    email.body,
  ].join('\n');
}
