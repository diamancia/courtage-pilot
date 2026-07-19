'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { demanderAutorisation } from '@/app/autorisations/actions';

// Petit retour visuel après l'envoi d'une demande (lit ?dem=... dans l'URL).
function Flash() {
  const dem = useSearchParams().get('dem');
  if (!dem) return null;
  const msg: Record<string, string> = {
    ok: 'Demande envoyée à l’administrateur ✅',
    anonyme: 'Connectez-vous avec votre nom pour demander un droit.',
    vide: 'Choisissez un droit à demander.',
  };
  if (!msg[dem]) return null;
  return <p className="demande-flash">{msg[dem]}</p>;
}

// Barre discrète en bas de l'appli : n'importe quelle personne connectée (compte
// nominatif) peut demander un droit ; la demande remonte à l'admin qui décide.
export function DemandeAutorisationFooter({
  named,
  delegables,
}: {
  named: boolean;
  delegables: { cap: string; label: string }[];
}) {
  const path = usePathname();
  return (
    <footer className="demande-footer">
      <Suspense fallback={null}>
        <Flash />
      </Suspense>
      <details>
        <summary>🔐 Demander une autorisation</summary>
        <div className="demande-body">
          {named ? (
            <form action={demanderAutorisation} className="demande-form">
              <input type="hidden" name="back" value={path} />
              <select name="capability" aria-label="Droit demandé">
                {delegables.map((d) => (
                  <option key={d.cap} value={d.cap}>{d.label}</option>
                ))}
              </select>
              <input name="message" placeholder="Motif (facultatif)" />
              <button type="submit" className="btn ghost">Envoyer à l’admin</button>
            </form>
          ) : (
            <p className="demande-hint">
              Connectez-vous avec <strong>votre nom</strong> (compte nominatif, sur la page de connexion)
              pour pouvoir demander un droit.
            </p>
          )}
        </div>
      </details>
    </footer>
  );
}
