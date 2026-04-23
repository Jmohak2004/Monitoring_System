const LANG_COLORS = {
  JavaScript: '#f7df1e', TypeScript: '#3178c6', Python: '#3572A5',
  Go: '#00ADD8', Rust: '#dea584', Java: '#b07219', 'C++': '#f34b7d',
  C: '#555555', Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138',
  Kotlin: '#A97BFF', Shell: '#89e051', HTML: '#e34c26', CSS: '#563d7c',
  Dockerfile: '#384d54', Vue: '#41b883', Dart: '#00B4AB',
};

export default function DonutChart({ data, size = 120 }) {
  if (!data || data.length === 0) return <div className="chart-empty">No data</div>;

  const total = data.reduce((a, b) => a + b.bytes, 0);
  const r = (size / 2) * 0.75;
  const cx = size / 2;
  const cy = size / 2;
  const stroke = size * 0.18;

  let offset = 0;
  const circumference = 2 * Math.PI * r;
  const slices = data.slice(0, 8).map(d => {
    const pct = d.bytes / total;
    const dash = pct * circumference;
    const gap = circumference - dash;
    const slice = { ...d, dash, gap, offset: offset * circumference, color: LANG_COLORS[d.lang] || '#64748b' };
    offset += pct;
    return slice;
  });

  return (
    <div className="donut-chart">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {slices.map((s, i) => (
          <circle
            key={i}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={`${s.dash} ${s.gap}`}
            strokeDashoffset={-s.offset}
            style={{ transition: 'stroke-dasharray 0.4s' }}
          />
        ))}
        <circle cx={cx} cy={cy} r={r - stroke / 2 - 2} fill="var(--surface)" />
      </svg>
      <div className="donut-legend">
        {slices.map((s, i) => (
          <div key={i} className="legend-item">
            <span className="legend-dot" style={{ background: s.color }} />
            <span className="legend-name">{s.lang}</span>
            <span className="legend-pct">{s.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
