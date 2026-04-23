import { useState, useEffect, useCallback, useRef } from 'react';
import { promQuery, promQueryRange, toBarData, toTimeSeries, sumVals } from '../utils/prometheus';
import SparklineChart from './SparklineChart';

const PROM = import.meta.env.VITE_PROMETHEUS_URL || 'http://localhost:9090';

// ── Reusable panel wrapper ────────────────────────────────────────────────────
function Panel({ title, subtitle, children, span = 1, loading = false, error = null }) {
  return (
    <div className={`dash-panel span-${span}`}>
      <div className="panel-header">
        <div>
          <div className="panel-title">{title}</div>
          {subtitle && <div className="panel-subtitle">{subtitle}</div>}
        </div>
      </div>
      <div className="panel-body">
        {loading && <div className="panel-loading"><span className="spinner" /> Loading…</div>}
        {!loading && error && <div className="panel-error">⚠ {error}</div>}
        {!loading && !error && children}
      </div>
    </div>
  );
}

// ── Horizontal bar chart ──────────────────────────────────────────────────────
function HBarChart({ data, color = '#6366f1', unit = '', maxOverride }) {
  if (!data || data.length === 0) return <div className="panel-empty">No data yet</div>;
  const max = maxOverride ?? Math.max(...data.map(d => d.value), 1);
  return (
    <div className="hbar-chart">
      {data.slice(0, 10).map((d, i) => (
        <div key={i} className="hbar-row">
          <div className="hbar-label" title={d.label}>{d.label.split('/').pop()}</div>
          <div className="hbar-track">
            <div
              className="hbar-fill"
              style={{ width: `${Math.max(2, (d.value / max) * 100)}%`, background: color }}
            />
          </div>
          <div className="hbar-value">{d.value.toLocaleString()}{unit}</div>
        </div>
      ))}
    </div>
  );
}

// ── Big number stat ───────────────────────────────────────────────────────────
function BigStat({ value, label, color, icon, trend }) {
  return (
    <div className="big-stat">
      {icon && <div className="big-stat-icon">{icon}</div>}
      <div className="big-stat-value" style={{ color }}>{value}</div>
      <div className="big-stat-label">{label}</div>
      {trend != null && (
        <div className={`big-stat-trend ${trend >= 0 ? 'up' : 'down'}`}>
          {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}
        </div>
      )}
    </div>
  );
}

// ── Multi-series sparkline panel ──────────────────────────────────────────────
function MultiSparkline({ series, height = 100 }) {
  if (!series || series.length === 0) return <div className="panel-empty">No data yet</div>;
  return (
    <div className="multi-spark">
      {series.map((s, i) => (
        <div key={i} className="spark-row">
          <div className="spark-label">
            <span className="spark-dot" style={{ background: s.color }} />
            <span title={s.label}>{s.label.split('/').pop()}</span>
          </div>
          <SparklineChart
            data={s.data}
            width={260}
            height={height}
            color={s.color}
            fill
            showGrid
            showXLabels
            showYLabels
            strokeWidth={1.5}
          />
        </div>
      ))}
    </div>
  );
}

const COLORS = ['#6366f1', '#2ecc71', '#3498db', '#e67e22', '#9b59b6', '#e74c3c', '#f39c12', '#1abc9c'];

// ── Prometheus Query Tester ───────────────────────────────────────────────────
const EXAMPLE_QUERIES = [
  { label: 'Stars per repo', expr: 'github_stars' },
  { label: 'Forks per repo', expr: 'github_forks' },
  { label: 'Open issues per repo', expr: 'github_open_issues' },
  { label: 'Open PRs per repo', expr: 'github_open_pull_requests' },
  { label: 'Contributors per repo', expr: 'github_contributors_total' },
  { label: 'Commits (last 30d)', expr: 'github_commits_last_30d' },
  { label: 'Workflow success rate (%)', expr: 'github_workflow_success_rate * 100' },
  { label: 'Total workflow runs', expr: 'github_workflow_runs_total' },
  { label: 'Last build status (1=pass)', expr: 'github_last_build_status' },
  { label: 'Node.js heap used (MB)', expr: 'nodejs_heap_size_used_bytes / 1024 / 1024' },
  { label: 'Node.js event loop lag (ms)', expr: 'nodejs_eventloop_lag_seconds * 1000' },
  { label: 'HTTP scrape duration (ms)', expr: 'scrape_duration_seconds * 1000' },
  { label: 'All metrics count', expr: 'count({__name__=~".+"})' },
  { label: 'Backend up?', expr: 'up{job="github-cicd-backend"}' },
];

function QueryTester() {
  const [expr, setExpr] = useState('github_stars');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef();

  async function run(e) {
    e?.preventDefault();
    if (!expr.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await promQuery(expr.trim());
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function pickExample(q) {
    setExpr(q.expr);
    setResult(null);
    setError('');
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  return (
    <div className="query-tester">
      <div className="qt-header">
        <div className="qt-title">PromQL Query Tester</div>
        <a
          href={`${PROM}/graph`}
          target="_blank"
          rel="noreferrer"
          className="qt-open-prom"
        >
          Open Prometheus UI →
        </a>
      </div>

      <div className="qt-examples">
        {EXAMPLE_QUERIES.map((q, i) => (
          <button
            key={i}
            className={`qt-example-btn ${expr === q.expr ? 'active' : ''}`}
            onClick={() => pickExample(q)}
          >
            {q.label}
          </button>
        ))}
      </div>

      <form className="qt-form" onSubmit={run}>
        <input
          ref={inputRef}
          className="qt-input"
          value={expr}
          onChange={e => setExpr(e.target.value)}
          placeholder="e.g. github_stars or rate(github_workflow_runs_total[5m])"
          spellCheck={false}
        />
        <button type="submit" className="qt-run-btn" disabled={loading}>
          {loading ? '…' : '▶ Run'}
        </button>
      </form>

      {error && <div className="qt-error">⚠ {error}</div>}

      {result && (
        <div className="qt-result">
          <div className="qt-result-header">
            <span className="qt-result-count">{result.length} series returned</span>
          </div>
          <div className="qt-table-wrap">
            <table className="qt-table">
              <thead>
                <tr>
                  <th>Labels</th>
                  <th>Value</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {result.map((r, i) => {
                  const labels = Object.entries(r.metric)
                    .filter(([k]) => k !== '__name__')
                    .map(([k, v]) => `${k}="${v}"`)
                    .join(', ');
                  const val = parseFloat(r.value[1]);
                  const ts = new Date(r.value[0] * 1000).toLocaleTimeString();
                  return (
                    <tr key={i}>
                      <td className="qt-labels">
                        {r.metric.__name__ && (
                          <span className="qt-metric-name">{r.metric.__name__}</span>
                        )}
                        {labels && <span className="qt-label-str">{`{${labels}}`}</span>}
                      </td>
                      <td className="qt-val">{isNaN(val) ? r.value[1] : val.toLocaleString(undefined, { maximumFractionDigits: 4 })}</td>
                      <td className="qt-ts">{ts}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Also render as a horizontal bar chart if numeric */}
          {result.length > 1 && !isNaN(parseFloat(result[0]?.value[1])) && (
            <div className="qt-visual">
              <div className="qt-visual-title">Visual</div>
              <HBarChart data={toBarData(result, 'repo')} color="#6366f1" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export default function PrometheusDashboard() {
  const [metrics, setMetrics] = useState({});
  const [timeSeries, setTimeSeries] = useState({});
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);

  const fetchAll = useCallback(async () => {
    try {
      const now = Date.now();
      const h6 = now - 6 * 60 * 60 * 1000;
      const h1 = now - 1 * 60 * 60 * 1000;

      const [
        stars, forks, issues, prs, contributors, commits,
        successRate, totalRuns, upTargets,
        nodeCpu, nodeHeap,
      ] = await Promise.allSettled([
        promQuery('github_stars'),
        promQuery('github_forks'),
        promQuery('github_open_issues'),
        promQuery('github_open_pull_requests'),
        promQuery('github_contributors_total'),
        promQuery('github_commits_last_30d'),
        promQuery('github_workflow_success_rate * 100'),
        promQuery('github_workflow_runs_total'),
        promQuery('up'),
        promQueryRange('rate(process_cpu_user_seconds_total[1m]) * 100', h1, now, '30s'),
        promQueryRange('nodejs_heap_size_used_bytes / 1024 / 1024', h1, now, '30s'),
      ]);

      const val = r => (r.status === 'fulfilled' ? r.value : []);

      setMetrics({
        stars: val(stars),
        forks: val(forks),
        issues: val(issues),
        prs: val(prs),
        contributors: val(contributors),
        commits: val(commits),
        successRate: val(successRate),
        totalRuns: val(totalRuns),
        upTargets: val(upTargets),
        totalStars: sumVals(val(stars)),
        totalForks: sumVals(val(forks)),
        totalIssues: sumVals(val(issues)),
        totalPRs: sumVals(val(prs)),
        totalContributors: sumVals(val(contributors)),
        totalCommits: sumVals(val(commits)),
        avgSuccessRate: (() => {
          const sr = val(successRate);
          if (!sr.length) return null;
          const avg = sr.reduce((a, r) => a + parseFloat(r.value[1]), 0) / sr.length;
          return Math.round(avg);
        })(),
      });

      setTimeSeries({
        cpu: nodeCpu.status === 'fulfilled' ? toTimeSeries(nodeCpu.value) : [],
        heap: nodeHeap.status === 'fulfilled' ? toTimeSeries(nodeHeap.value) : [],
      });

      setLastRefresh(new Date());
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 30000);
    return () => clearInterval(id);
  }, [fetchAll]);

  const successColor = metrics.avgSuccessRate == null ? '#64748b'
    : metrics.avgSuccessRate >= 90 ? '#2ecc71'
    : metrics.avgSuccessRate >= 70 ? '#f39c12'
    : '#e74c3c';

  const upCount = metrics.upTargets?.filter(t => t.value[1] === '1').length ?? 0;
  const totalTargets = metrics.upTargets?.length ?? 0;

  return (
    <div className="prom-dashboard">
      {/* ── Header ── */}
      <div className="dash-header">
        <div className="dash-title-row">
          <div>
            <h2 className="dash-title">Live Metrics Dashboard</h2>
            <p className="dash-subtitle">
              Powered by Prometheus · Auto-refreshes every 30s
              {lastRefresh && <span className="last-refresh"> · Last updated {lastRefresh.toLocaleTimeString()}</span>}
            </p>
          </div>
          <button className="dash-refresh-btn" onClick={fetchAll} disabled={loading}>
            {loading ? '⟳ Refreshing…' : '⟳ Refresh'}
          </button>
        </div>
      </div>

      {/* ── Top stat bar ── */}
      <div className="dash-statbar">
        <BigStat icon="⭐" value={metrics.totalStars?.toLocaleString() ?? '—'} label="Total Stars" color="#f39c12" />
        <BigStat icon="🍴" value={metrics.totalForks?.toLocaleString() ?? '—'} label="Total Forks" color="#3498db" />
        <BigStat icon="🐛" value={metrics.totalIssues?.toLocaleString() ?? '—'} label="Open Issues" color="#e74c3c" />
        <BigStat icon="🔀" value={metrics.totalPRs?.toLocaleString() ?? '—'} label="Open PRs" color="#9b59b6" />
        <BigStat icon="👥" value={metrics.totalContributors?.toLocaleString() ?? '—'} label="Contributors" color="#2ecc71" />
        <BigStat icon="📝" value={metrics.totalCommits?.toLocaleString() ?? '—'} label="Commits (30d)" color="#6366f1" />
        <BigStat
          icon="✅"
          value={metrics.avgSuccessRate != null ? `${metrics.avgSuccessRate}%` : '—'}
          label="Avg Success Rate"
          color={successColor}
        />
        <BigStat
          icon="🎯"
          value={`${upCount}/${totalTargets}`}
          label="Targets Up"
          color={upCount === totalTargets && totalTargets > 0 ? '#2ecc71' : '#e74c3c'}
        />
      </div>

      {/* ── Panel grid ── */}
      <div className="dash-grid">

        {/* Stars per repo */}
        <Panel title="⭐ Stars" subtitle="Per repository" loading={loading && !metrics.stars}>
          <HBarChart data={toBarData(metrics.stars || [], 'repo')} color="#f39c12" />
        </Panel>

        {/* Forks per repo */}
        <Panel title="🍴 Forks" subtitle="Per repository" loading={loading && !metrics.forks}>
          <HBarChart data={toBarData(metrics.forks || [], 'repo')} color="#3498db" />
        </Panel>

        {/* Open Issues per repo */}
        <Panel title="🐛 Open Issues" subtitle="Per repository" loading={loading && !metrics.issues}>
          <HBarChart data={toBarData(metrics.issues || [], 'repo')} color="#e74c3c" />
        </Panel>

        {/* Open PRs per repo */}
        <Panel title="🔀 Open Pull Requests" subtitle="Per repository" loading={loading && !metrics.prs}>
          <HBarChart data={toBarData(metrics.prs || [], 'repo')} color="#9b59b6" />
        </Panel>

        {/* Contributors per repo */}
        <Panel title="👥 Contributors" subtitle="Per repository" loading={loading && !metrics.contributors}>
          <HBarChart data={toBarData(metrics.contributors || [], 'repo')} color="#2ecc71" />
        </Panel>

        {/* Commits per repo */}
        <Panel title="📝 Commits (Last 30d)" subtitle="Per repository" loading={loading && !metrics.commits}>
          <HBarChart data={toBarData(metrics.commits || [], 'repo')} color="#6366f1" />
        </Panel>

        {/* Workflow success rate per workflow */}
        <Panel title="✅ Workflow Success Rate" subtitle="By repo/workflow (last 7d)" span={2} loading={loading && !metrics.successRate}>
          {metrics.successRate && metrics.successRate.length > 0 ? (
            <div className="success-rate-grid">
              {metrics.successRate.map((r, i) => {
                const val = parseFloat(r.value[1]);
                const color = val >= 90 ? '#2ecc71' : val >= 70 ? '#f39c12' : '#e74c3c';
                const repo = r.metric.repo?.split('/').pop() || '?';
                const wf = r.metric.workflow || '?';
                return (
                  <div key={i} className="sr-item">
                    <div className="sr-label">{repo} · {wf}</div>
                    <div className="sr-bar-row">
                      <div className="sr-bar-track">
                        <div className="sr-bar-fill" style={{ width: `${val}%`, background: color }} />
                      </div>
                      <div className="sr-val" style={{ color }}>{val.toFixed(1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="panel-empty">No workflow runs tracked yet. Add a repo and wait for a CI/CD run.</div>
          )}
        </Panel>

        {/* Total workflow runs breakdown */}
        <Panel title="🏃 Workflow Runs Total" subtitle="All-time counts by status" span={2} loading={loading && !metrics.totalRuns}>
          {metrics.totalRuns && metrics.totalRuns.length > 0 ? (
            <div className="runs-breakdown">
              {(() => {
                const byStatus = {};
                metrics.totalRuns.forEach(r => {
                  const s = r.metric.status || 'unknown';
                  byStatus[s] = (byStatus[s] || 0) + parseFloat(r.value[1]);
                });
                const statusColors = { success: '#2ecc71', failure: '#e74c3c', cancelled: '#e67e22', skipped: '#95a5a6', timed_out: '#f39c12' };
                const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
                return (
                  <div className="runs-bd-wrap">
                    <div className="runs-bd-bar">
                      {Object.entries(byStatus).map(([s, c], i) => (
                        <div
                          key={i}
                          className="runs-bd-seg"
                          style={{ width: `${(c / total) * 100}%`, background: statusColors[s] || '#64748b' }}
                          title={`${s}: ${c}`}
                        />
                      ))}
                    </div>
                    <div className="runs-bd-legend">
                      {Object.entries(byStatus).map(([s, c], i) => (
                        <div key={i} className="runs-bd-item">
                          <span className="runs-bd-dot" style={{ background: statusColors[s] || '#64748b' }} />
                          <span className="runs-bd-label">{s}</span>
                          <span className="runs-bd-count">{c.toLocaleString()}</span>
                          <span className="runs-bd-pct muted">{((c / total) * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="panel-empty">No workflow runs tracked yet.</div>
          )}
        </Panel>

        {/* Backend CPU sparkline */}
        <Panel title="⚙ Backend CPU Usage" subtitle="Last 1 hour (% user time)" loading={loading && !timeSeries.cpu}>
          {timeSeries.cpu && timeSeries.cpu.length > 1 ? (
            <SparklineChart
              data={timeSeries.cpu}
              width={380}
              height={90}
              color="#6366f1"
              fill
              showGrid
              showXLabels
              showYLabels
              strokeWidth={2}
            />
          ) : (
            <div className="panel-empty">Collecting data… (needs ~1 min of data)</div>
          )}
        </Panel>

        {/* Backend Heap sparkline */}
        <Panel title="🧠 Backend Heap (MB)" subtitle="Last 1 hour — Node.js heap used" loading={loading && !timeSeries.heap}>
          {timeSeries.heap && timeSeries.heap.length > 1 ? (
            <SparklineChart
              data={timeSeries.heap}
              width={380}
              height={90}
              color="#2ecc71"
              fill
              showGrid
              showXLabels
              showYLabels
              strokeWidth={2}
            />
          ) : (
            <div className="panel-empty">Collecting data… (needs ~1 min of data)</div>
          )}
        </Panel>

        {/* Scrape targets */}
        <Panel title="🎯 Scrape Targets" subtitle="Prometheus target health" loading={loading && !metrics.upTargets} span={2}>
          {metrics.upTargets && metrics.upTargets.length > 0 ? (
            <div className="targets-table">
              {metrics.upTargets.map((t, i) => {
                const up = t.value[1] === '1';
                return (
                  <div key={i} className={`target-row ${up ? 'up' : 'down'}`}>
                    <span className={`target-dot ${up ? 'up' : 'down'}`} />
                    <span className="target-job">{t.metric.job}</span>
                    <span className="target-instance">{t.metric.instance}</span>
                    <span className={`target-status ${up ? 'up' : 'down'}`}>{up ? 'UP' : 'DOWN'}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="panel-empty">No targets</div>
          )}
        </Panel>

      </div>

      {/* ── Query Tester ── */}
      <QueryTester />
    </div>
  );
}
