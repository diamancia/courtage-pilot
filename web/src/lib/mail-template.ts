// Formatage du mail à transmettre au destinataire (fonction PURE, sans I/O).
// Partagée entre l'aperçu client et la persistance serveur => une seule source de vérité.

const TYPE_LABELS: Record<string, string> = {
  reporting_branche: 'Reporting branche',
  synergie_leads: 'Synergie / lead',
  reclamation: 'Réclamation',
  sinistre: 'Sinistre',
  souscription: 'Souscription',
  geste_commercial: 'Geste commercial',
  action_commerciale: 'Action commerciale',
  recouvrement: 'Recouvrement',
  reglement: 'Règlement',
  vip: 'VIP / prioritaire',
  non_identifie: 'Non identifié',
};

export type ChampsInjection = {
  montantSinistre?: string | null;
  numeroReference?: string | null; // n° attestation / dossier
  montantGeste?: string | null;
  clientNom?: string | null;
};

export type MailInput = {
  type: string;
  sousType?: string | null;
  objet: string;
  corps: string;
  champs: ChampsInjection;
  commentaire?: string | null;
  cabinetNom: string;
  departementNom?: string | null;
  destinataireNom?: string | null;
  destinataireEmail?: string | null;
  delaiCibleJours?: number | null;
  compagnieNom?: string | null;
};

export type MailFormate = { objet: string; corps: string };

export function typeLabelFr(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

/** Construit l'objet + le corps du mail prêt à être envoyé au service destinataire. */
export function formaterMail(m: MailInput): MailFormate {
  const label = typeLabelFr(m.type);
  const ref = m.champs.numeroReference?.trim();
  const objet = `[${label}${m.sousType ? ` · ${m.sousType}` : ''}] ${m.objet}${ref ? ` — réf ${ref}` : ''}`;

  const lignes: string[] = [];
  lignes.push(`Bonjour ${m.destinataireNom ?? ''}`.trim() + ',');
  lignes.push('');
  lignes.push(
    `Le cabinet « ${m.cabinetNom} » vous transmet le dossier suivant pour traitement` +
      (m.departementNom ? ` (service : ${m.departementNom})` : '') +
      '.',
  );
  lignes.push('');

  // Bloc récapitulatif structuré.
  lignes.push('— Récapitulatif —');
  lignes.push(`• Type : ${label}`);
  if (m.compagnieNom) lignes.push(`• Compagnie : ${m.compagnieNom}`);
  if (m.sousType) lignes.push(`• Produit / branche : ${m.sousType}`);
  if (m.champs.clientNom?.trim()) lignes.push(`• Client : ${m.champs.clientNom.trim()}`);
  if (ref) lignes.push(`• N° attestation / dossier : ${ref}`);
  if (m.champs.montantSinistre?.trim())
    lignes.push(`• Montant du sinistre : ${m.champs.montantSinistre.trim()} DH`);
  if (m.champs.montantGeste?.trim())
    lignes.push(`• Montant geste commercial : ${m.champs.montantGeste.trim()} DH`);
  if (m.delaiCibleJours != null) lignes.push(`• Délai cible de traitement : ${m.delaiCibleJours} j`);
  lignes.push('');

  // Contenu original du flux.
  if (m.corps.trim()) {
    lignes.push('— Message d’origine —');
    lignes.push(m.corps.trim());
    lignes.push('');
  }

  if (m.commentaire?.trim()) {
    lignes.push('— Proposition / commentaire du cabinet —');
    lignes.push(m.commentaire.trim());
    lignes.push('');
  }

  lignes.push('Cordialement,');
  lignes.push(m.cabinetNom);

  return { objet, corps: lignes.join('\n') };
}
