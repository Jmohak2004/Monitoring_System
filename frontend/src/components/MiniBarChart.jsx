export default function MiniBarChart({ data, color = '#6366f1', height = 48, label }) {
  if (!data || data.length === 0) return <div className="chart-empty">No data</div>;
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="mini-bar-chart">
      {label && <div className="chart-label">{label}</div>}
      <div className="bars" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="bar-wrap" title={`${d.label}: ${d.value}`}>
            <div
              className="bar"
              style={{
                height: `${Math.max(2, (d.value / max) * height)}px`,
                background: d.color || color,
              }}
            />
          </div>
        ))}
      </div>
      {data.length <= 12 && (
        <div className="bar-labels">
          {data.map((d, i) => (
            <div key={i} className="bar-x-label">{d.label}</div>
          ))}
        </div>
      )}
    </div>
  );
}
