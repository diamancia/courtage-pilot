import type { IndicateursCles } from '@/lib/indicateurs';

// Bande des 3 indicateurs de tête (TRO · CA du mois · croissance vs an dernier).
// Chiffres fortement contrastés + flèche de tendance colorée.

function dh(n: number) {
  return `${Math.round(n).toLocaleString('fr-FR')} DH`;
}

export function IndicateursTete({ ind }: { ind: IndicateursCles }) {
  const croissancePositive = ind.croissanceNb >= 0;
  const flechePct =
    ind.croissancePct == null ? '—' : `${croissancePositive ? '▲' : '▼'} ${Math.abs(ind.croissancePct)} %`;
  const signeNb = `${croissancePositive ? '+' : '−'}${Math.abs(ind.croissanceNb)}`;

  return (
    <div className="kpi-grid kpi-grid--3">
      <div className="kpi">
        <div className="label">🎯 TRO (atteinte objectif)</div>
        <div className="value">{ind.troPct != null ? `${ind.troPct} %` : '—'}</div>
        <div className="kpi-note">{ind.troObj > 0 ? `${ind.troReal} / ${ind.troObj} affaires nouvelles` : 'objectif non défini'}</div>
      </div>

      <div className="kpi">
        <div className="label">💰 CA du mois</div>
        <div className="value">{dh(ind.caMois)}</div>
        <div className="kpi-note">primes réalisées ce mois-ci</div>
      </div>

      <div className="kpi">
        <div className="label">📊 Croissance vs an dernier</div>
        <div className={`value ${croissancePositive ? 'up' : 'down'}`}>{flechePct}</div>
        <div className="kpi-note">
          {signeNb} affaire(s) — {ind.nbAnnee} cette année vs {ind.nbAnneePrec} l’an dernier
        </div>
      </div>
    </div>
  );
}
