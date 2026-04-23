export default function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ color: color || 'var(--accent)' }}>{icon}</div>
      <div className="stat-body">
        <div className="stat-value" style={{ color: color }}>{value ?? '—'}</div>
        <div className="stat-label">{label}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}
