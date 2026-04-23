import { useState, useEffect, useCallback } from 'react';
import { API } from '../constants';
import { apiFetch, RateLimitError } from '../utils/api';
import ErrorMessage from './ErrorMessage';
import { statusColor, statusLabel } from '../utils/statusHelpers';
import { formatDuration, timeAgo } from '../utils/formatters';
import WorkflowRunRow from './WorkflowRunRow';
import StatCard from './StatCard';
import DonutChart from './DonutChart';
import ContributorsSection from './ContributorsSection';
import IssuesTab from './IssuesTab';
import PullRequestsTab from './PullRequestsTab';
import CommitsTab from './CommitsTab';

const TABS = ['Overview', 'CI/CD', 'Commits', 'Issues', 'Pull Requests', 'Contributors'];

export default function RepoCard({ repo, onRemove }) {
  const [runs, setRuns] = useState([]);
  const [info, setInfo] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [tab, setTab] = useState('Overview');
  const [expanded, setExpanded] = useState(false);

  const { owner, name } = repo;

  const fetchRuns = useCallback(async () => {
    try {
      const res = await fetch(`${API}/repos/${owner}/${name}/runs`);
      const data = await res.json();
      if (res.status === 429) throw new RateLimitError(data.hint);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch runs');
      setRuns(data);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [owner, name]);

  useEffect(() => {
    fetchRuns();
    const interval = setInterval(fetchRuns, 60000);
    return () => clearInterval(interval);
  }, [fetchRuns]);

  useEffect(() => {
    apiFetch(`/repos/${owner}/${name}/info`).then(setInfo).catch(() => {});
    apiFetch(`/repos/${owner}/${name}/languages`).then(setLanguages).catch(() => {});
  }, [owner, name]);

  async function handleRemove() {
    setRemoving(true);
    try {
      await fetch(`${API}/repos/${repo.id}`, { method: 'DELETE' });
      onRemove(repo.id);
    } catch {
      setRemoving(false);
    }
  }

  const lastRun = runs[0];
  const successCount = runs.filter(r => r.conclusion === 'success').length;
  const totalConcluded = runs.filter(r => r.conclusion).length;
  const successRate = totalConcluded > 0 ? Math.round((successCount / totalConcluded) * 100) : null;

  const successColor = successRate === null ? '#64748b'
    : successRate >= 90 ? '#2ecc71'
    : successRate >= 70 ? '#f39c12'
    : '#e74c3c';

  return (
    <div className={`repo-card ${expanded ? 'expanded' : ''}`}>
      {/* ── Card Header ── */}
      <div className="repo-header">
        <div className="repo-title">
          <a href={`https://github.com/${owner}/${name}`} target="_blank" rel="noreferrer">
            <span className="repo-owner">{owner}</span>
            <span className="repo-sep">/</span>
            <span className="repo-name-text">{name}</span>
          </a>
          {lastRun && (
            <span className="repo-badge" style={{ background: statusColor(lastRun) }}>
              {statusLabel(lastRun)}
            </span>
          )}
          {info?.visibility && (
            <span className="visibility-badge">{info.visibility}</span>
          )}
        </div>
        <div className="repo-actions">
          {info?.language && <span className="lang-tag">{info.language}</span>}
          <button className="btn-expand" onClick={() => setExpanded(v => !v)}>
            {expanded ? '▲ Collapse' : '▼ Expand'}
          </button>
          <button className="btn-remove" onClick={handleRemove} disabled={removing}>
            {removing ? '…' : 'Remove'}
          </button>
        </div>
      </div>

      {/* ── Description + quick stats ── */}
      {info?.description && (
        <p className="repo-description">{info.description}</p>
      )}

      <div className="repo-quickstats">
        {info?.stars != null && (
          <span className="quickstat">⭐ {info.stars.toLocaleString()}</span>
        )}
        {info?.forks != null && (
          <span className="quickstat">🍴 {info.forks.toLocaleString()}</span>
        )}
        {info?.openIssues != null && (
          <span className="quickstat">🐛 {info.openIssues.toLocaleString()} issues</span>
        )}
        {info?.watchers != null && (
          <span className="quickstat">👁 {info.watchers.toLocaleString()}</span>
        )}
        {info?.license && (
          <span className="quickstat">📄 {info.license}</span>
        )}
        {info?.topics?.slice(0, 4).map(t => (
          <span key={t} className="topic-pill">{t}</span>
        ))}
      </div>

      {/* ── Mini summary row ── */}
      <div className="repo-summary-row">
        <div className="summary-stat">
          <span className="summary-num" style={{ color: successColor }}>
            {successRate !== null ? `${successRate}%` : '—'}
          </span>
          <span className="summary-lbl">success rate</span>
        </div>
        <div className="summary-stat">
          <span className="summary-num">{runs.length}</span>
          <span className="summary-lbl">runs tracked</span>
        </div>
        {lastRun && (
          <div className="summary-stat">
            <span className="summary-num">{timeAgo(lastRun.createdAt)}</span>
            <span className="summary-lbl">last run</span>
          </div>
        )}
        {lastRun?.durationSeconds && (
          <div className="summary-stat">
            <span className="summary-num">{formatDuration(lastRun.durationSeconds)}</span>
            <span className="summary-lbl">last duration</span>
          </div>
        )}
      </div>

      {/* ── Expanded tabbed view ── */}
      {expanded && (
        <div className="repo-tabs-wrap">
          <div className="repo-tabs">
            {TABS.map(t => (
              <button
                key={t}
                className={`tab-btn ${tab === t ? 'active' : ''}`}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="tab-content">
            {/* OVERVIEW TAB */}
            {tab === 'Overview' && (
              <div className="overview-tab">
                <div className="stat-cards-row">
                  <StatCard icon="⭐" label="Stars" value={info?.stars?.toLocaleString()} color="#f39c12" />
                  <StatCard icon="🍴" label="Forks" value={info?.forks?.toLocaleString()} color="#3498db" />
                  <StatCard icon="🐛" label="Open Issues" value={info?.openIssues?.toLocaleString()} color="#e74c3c" />
                  <StatCard icon="👁" label="Watchers" value={info?.watchers?.toLocaleString()} color="#9b59b6" />
                  <StatCard icon="✅" label="Success Rate" value={successRate !== null ? `${successRate}%` : '—'} color={successColor} />
                  <StatCard icon="🏃" label="Total Runs" value={runs.length} color="#6366f1" />
                </div>

                {languages.length > 0 && (
                  <div className="languages-section">
                    <div className="section-title">Languages</div>
                    <DonutChart data={languages} size={140} />
                  </div>
                )}

                {info && (
                  <div className="repo-meta-grid">
                    {info.defaultBranch && <div className="meta-item"><span className="meta-key">Default branch</span><span className="meta-val">{info.defaultBranch}</span></div>}
                    {info.license && <div className="meta-item"><span className="meta-key">License</span><span className="meta-val">{info.license}</span></div>}
                    {info.createdAt && <div className="meta-item"><span className="meta-key">Created</span><span className="meta-val">{new Date(info.createdAt).toLocaleDateString()}</span></div>}
                    {info.pushedAt && <div className="meta-item"><span className="meta-key">Last push</span><span className="meta-val">{timeAgo(info.pushedAt)}</span></div>}
                    {info.size && <div className="meta-item"><span className="meta-key">Size</span><span className="meta-val">{(info.size / 1024).toFixed(1)} MB</span></div>}
                  </div>
                )}
              </div>
            )}

            {/* CI/CD TAB */}
            {tab === 'CI/CD' && (
              <div className="cicd-tab">
                {loading && <p className="muted">Loading runs…</p>}
                {error && <ErrorMessage error={error} />}
                {!loading && runs.length === 0 && !error && (
                  <p className="muted">No workflow runs found.</p>
                )}

                {/* Run outcome bar chart */}
                {runs.length > 0 && (() => {
                  const counts = {};
                  runs.forEach(r => {
                    const k = r.conclusion || r.status;
                    counts[k] = (counts[k] || 0) + 1;
                  });
                  const statusColorMap = { success: '#2ecc71', failure: '#e74c3c', cancelled: '#e67e22', in_progress: '#3498db', skipped: '#95a5a6' };
                  const chartData = Object.entries(counts).map(([k, v]) => ({ label: k, value: v, color: statusColorMap[k] || '#64748b' }));
                  return (
                    <div className="runs-chart-wrap">
                      <div className="section-title">Run outcomes</div>
                      <div className="outcome-pills">
                        {chartData.map(d => (
                          <div key={d.label} className="outcome-pill" style={{ borderColor: d.color }}>
                            <span className="outcome-dot" style={{ background: d.color }} />
                            <span>{d.label}</span>
                            <strong style={{ color: d.color }}>{d.value}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="runs-list">
                  {runs.slice(0, 15).map(run => (
                    <WorkflowRunRow key={run.id} run={run} />
                  ))}
                </div>
              </div>
            )}

            {/* COMMITS TAB */}
            {tab === 'Commits' && <CommitsTab owner={owner} name={name} />}

            {/* ISSUES TAB */}
            {tab === 'Issues' && <IssuesTab owner={owner} name={name} />}

            {/* PRs TAB */}
            {tab === 'Pull Requests' && <PullRequestsTab owner={owner} name={name} />}

            {/* CONTRIBUTORS TAB */}
            {tab === 'Contributors' && <ContributorsSection owner={owner} name={name} />}
          </div>
        </div>
      )}
    </div>
  );
}
