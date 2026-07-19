import type { ReactNode } from 'react';

// Kit de graphiques maison (SVG, sans librairie) : camembert (donut) + histogramme.
// Couleurs dérivées de la charte (violet / bleu / canari + compléments).

export const CHART_COLORS = [
  '#7c3aed', '#2563eb', '#ffd63a', '#ec4899', '#06b6d4', '#f97316', '#10b981', '#8b5cf6', '#ef4444',
];

export type Datum = { label: string; value: number };

function fmt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR');
}

// Règle des camemberts lisibles : garder au plus N parts, le reste regroupé
// dans une part « Autres ». Évite les camemberts illisibles à 15 tranches.
export function topNplusAutres(data: Datum[], n = 3, autresLabel = 'Autres'): Datum[] {
  const items = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  if (items.length <= n) return items;
  const top = items.slice(0, n);
  const reste = items.slice(n).reduce((s, d) => s + d.value, 0);
  if (reste > 0) top.push({ label: autresLabel, value: reste });
  return top;
}

// --- Camembert / anneau ------------------------------------------------------
function polar(cx: number, cy: number, r: number, angle: number) {
  const a = (angle - 90) * (Math.PI / 180);
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

export function Donut({
  data,
  unit = '',
  size = 190,
}: {
  data: Datum[];
  unit?: string;
  size?: number;
}): ReactNode {
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 6;
  const rIn = r * 0.58;

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Camembert">
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--border)" strokeWidth={r - rIn} />
        ) : items.length === 1 ? (
          <circle cx={cx} cy={cy} r={(r + rIn) / 2} fill="none" stroke={CHART_COLORS[0]} strokeWidth={r - rIn} />
        ) : (
          (() => {
            let acc = 0;
            return items.map((d, i) => {
              const start = (acc / total) * 360;
              acc += d.value;
              const end = (acc / total) * 360;
              const large = end - start > 180 ? 1 : 0;
              const [x1, y1] = polar(cx, cy, r, start);
              const [x2, y2] = polar(cx, cy, r, end);
              const [x3, y3] = polar(cx, cy, rIn, end);
              const [x4, y4] = polar(cx, cy, rIn, start);
              const path = `M${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} L${x3} ${y3} A${rIn} ${rIn} 0 ${large} 0 ${x4} ${y4} Z`;
              return <path key={i} d={path} fill={CHART_COLORS[i % CHART_COLORS.length]} />;
            });
          })()
        )}
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--text)">{fmt(total)}</text>
        <text x={cx} y={cy + 15} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{unit || 'total'}</text>
      </svg>
      <ul className="chart-legend">
        {items.map((d, i) => {
          const pct = total ? Math.round((d.value / total) * 100) : 0;
          return (
            <li key={i}>
              <span className="dot" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
              <span className="lg-label">{d.label}</span>
              <span className="lg-val">{fmt(d.value)}{unit ? ` ${unit}` : ''} · {pct}%</span>
            </li>
          );
        })}
        {items.length === 0 && <li className="lg-empty">Aucune donnée</li>}
      </ul>
    </div>
  );
}

// --- Courbe de progression (dans le temps) -----------------------------------
export function LineChart({
  data,
  unit = '',
  height = 210,
}: {
  data: Datum[];
  unit?: string;
  height?: number;
}): ReactNode {
  const w = 560;
  const h = height;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const pts = data;
  const max = Math.max(1, ...pts.map((d) => d.value));
  const X = (i: number) => (pts.length <= 1 ? padL + innerW / 2 : padL + (i / (pts.length - 1)) * innerW);
  const Y = (v: number) => padT + innerH - (v / max) * innerH;
  const iMax = pts.length ? pts.reduce((m, d, i) => (d.value > pts[m].value ? i : m), 0) : 0;
  const line = pts.map((d, i) => `${i === 0 ? 'M' : 'L'}${X(i).toFixed(1)} ${Y(d.value).toFixed(1)}`).join(' ');
  const area = pts.length
    ? `${line} L${X(pts.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L${X(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
    : '';
  const niveaux = [0, 0.5, 1];

  if (pts.length === 0) {
    return <div className="lg-empty" style={{ padding: 24 }}>Aucune donnée</div>;
  }

  return (
    <div className="line-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ height: 'auto', display: 'block' }} role="img" aria-label="Courbe de progression">
        <defs>
          <linearGradient id="lineArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_COLORS[0]} stopOpacity="0.28" />
            <stop offset="100%" stopColor={CHART_COLORS[0]} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* lignes de repère + graduation Y */}
        {niveaux.map((n, i) => {
          const y = padT + innerH - n * innerH;
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--border)" strokeWidth="1" strokeDasharray={n === 0 ? '' : '3 4'} />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="var(--text-muted)">{fmt(max * n)}</text>
            </g>
          );
        })}
        {/* aire + courbe */}
        <path d={area} fill="url(#lineArea)" />
        <path d={line} fill="none" stroke={CHART_COLORS[0]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {/* points */}
        {pts.map((d, i) => (
          <circle key={i} cx={X(i)} cy={Y(d.value)} r={i === iMax || i === pts.length - 1 ? 3.5 : 2.4} fill={CHART_COLORS[i === iMax ? 2 : 0]} stroke="var(--surface)" strokeWidth="1.5" />
        ))}
        {/* valeur du point le plus haut et du dernier point */}
        {[iMax, pts.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={X(i)} y={Y(pts[i].value) - 8} textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--text)">
            {fmt(pts[i].value)}
          </text>
        ))}
        {/* étiquettes X */}
        {pts.map((d, i) => (
          <text key={i} x={X(i)} y={h - 8} textAnchor="middle" fontSize="9" fill="var(--text-muted)">{d.label}</text>
        ))}
      </svg>
      {unit && <p className="chart-unit">en {unit}</p>}
    </div>
  );
}

// --- Jauge (un chiffre face à un objectif) -----------------------------------
export function Gauge({
  value,
  max,
  unit = '',
  caption,
}: {
  value: number;
  max: number;
  unit?: string;
  caption?: string;
}): ReactNode {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const size = 200;
  const cx = size / 2;
  const cy = 104;
  const r = 84;
  const sw = 18;
  const arc = (a0: number, a1: number) => {
    const p0 = [cx + r * Math.cos((a0 * Math.PI) / 180), cy + r * Math.sin((a0 * Math.PI) / 180)];
    const p1 = [cx + r * Math.cos((a1 * Math.PI) / 180), cy + r * Math.sin((a1 * Math.PI) / 180)];
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A${r} ${r} 0 ${large} 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
  };
  const pctTxt = Math.round(pct * 100);

  return (
    <div className="gauge-wrap">
      <svg viewBox={`0 0 ${size} 124`} width="100%" style={{ maxWidth: 240, height: 'auto', display: 'block', margin: '0 auto' }} role="img" aria-label="Jauge d’objectif">
        <defs>
          <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={CHART_COLORS[0]} />
            <stop offset="100%" stopColor={CHART_COLORS[1]} />
          </linearGradient>
        </defs>
        <path d={arc(180, 360)} fill="none" stroke="var(--border)" strokeWidth={sw} strokeLinecap="round" />
        {pct > 0 && (
          <path d={arc(180, 180 + pct * 180)} fill="none" stroke="url(#gaugeGrad)" strokeWidth={sw} strokeLinecap="round" />
        )}
        <text x={cx} y={cy - 18} textAnchor="middle" fontSize="30" fontWeight="800" fill="var(--text)">{pctTxt}%</text>
        <text x={cx} y={cy} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
          {fmt(value)} / {fmt(max)}{unit ? ` ${unit}` : ''}
        </text>
      </svg>
      {caption && <p className="gauge-cap">{caption}</p>}
    </div>
  );
}

// --- Histogramme (barres verticales) -----------------------------------------
export function Histogram({
  data,
  unit = '',
  height = 200,
}: {
  data: Datum[];
  unit?: string;
  height?: number;
}): ReactNode {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="hist">
      {data.length === 0 ? (
        <div className="lg-empty" style={{ padding: 24 }}>Aucune donnée</div>
      ) : (
        <div className="hist-bars" style={{ height }}>
          {data.map((d, i) => (
            <div key={i} className="hist-col" title={`${d.label} : ${fmt(d.value)} ${unit}`}>
              <span className="hist-v">{fmt(d.value)}</span>
              <span
                className="hist-bar"
                style={{
                  height: `${(d.value / max) * 100}%`,
                  background: `linear-gradient(180deg, ${CHART_COLORS[i % CHART_COLORS.length]}, ${CHART_COLORS[i % CHART_COLORS.length]}bb)`,
                }}
              />
              <span className="hist-l">{d.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
