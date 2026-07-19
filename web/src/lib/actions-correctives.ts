// Actions correctives proposées à la clôture d'une tâche AUTO (signal chiffré).
// Cocher une action crée une tâche de suivi pour l'équipe du cabinet concerné.
// Client-safe (pas de 'server-only') : utilisé dans le rendu ET les actions serveur.

export const ACTIONS_CORRECTIVES: Record<string, { label: string; categorie: string }> = {
  relance_inactifs: { label: 'Relancer les clients inactifs', categorie: 'relance' },
  visites_courtoisie: { label: 'Augmenter les visites de courtoisie aux clients', categorie: 'visite' },
  campagne_emailing: { label: 'Lancer une campagne d’emailing avec actions promotionnelles', categorie: 'campagne' },
  focus_recommandation: { label: 'Se concentrer sur la recommandation client', categorie: 'relance' },
  accent_operation: { label: 'Mettre l’accent sur l’opération commerciale en cours', categorie: 'campagne' },
  promo_produit: { label: 'Pousser un produit spécifique (offre ciblée)', categorie: 'campagne' },
};
