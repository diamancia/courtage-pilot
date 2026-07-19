// Graphe à barres horizontales, autonome (aucune lib externe, SSR pur).
// Palette sobre, accessible en clair/sombre (couleurs via variables CSS).

export type Barre = { label: string; value: number };

const PALETTE = ['#1f5fbf', '#16794b', '#9a6300', '#7c3aed', '#0e7490', '#b3261e'];

export function BarList({
  data,
  unite = '',
  format,
}: {
  data: Barre[];
  unite?: string;
  format?: (n: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const fmt = format ?? ((n: number) => n.toLocaleString('fr-FR'));

  if (data.length === 0) return <div className="empty">Aucune donnée.</div>;

  return (
    <div style={{ display: 'grid', gap: 10, padding: 16 }}>
      {data.map((d, i) => (
        <div key={d.label} style={{ display: 'grid', gridTemplateColumns: '140px 1fr auto', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {d.label}
          </span>
          <span
            style={{
              display: 'block',
              height: 14,
              borderRadius: 4,
              background: PALETTE[i % PALETTE.length],
              width: `${Math.round((d.value / max) * 100)}%`,
              minWidth: d.value > 0 ? 4 : 0,
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, textAlign: 'right' }}>
            {fmt(d.value)}
            {unite}
          </span>
        </div>
      ))}
    </div>
  );
}
