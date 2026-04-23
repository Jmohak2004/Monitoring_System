import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/api';
import { timeAgo } from '../utils/formatters';
import ErrorMessage from './ErrorMessage';

export default function IssuesTab({ owner, name }) {
  const [issues, setIssues] = useState([]);
  const [filter, setFilter] = useState('open');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/repos/${owner}/${name}/issues?state=${filter}`)
      .then(setIssues)
      .catch(err => setIssues({ _error: err }))
      .finally(() => setLoading(false));
  }, [owner, name, filter]);

  const labelColors = label => `#${label.color}`;

  return (
    <div className="issues-tab">
      <div className="tab-filter-row">
        {['open', 'closed', 'all'].map(s => (
          <button
            key={s}
            className={`filter-btn ${filter === s ? 'active' : ''}`}
            onClick={() => setFilter(s)}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span className="muted" style={{ fontSize: 12 }}>{issues.length} shown</span>
      </div>

      {loading && <p className="muted">Loading…</p>}
      {issues?._error && <ErrorMessage error={issues._error} />}

      <div className="issues-list">
        {Array.isArray(issues) && issues.map(issue => (
          <a key={issue.id} href={issue.url} target="_blank" rel="noreferrer" className="issue-row">
            <span className={`issue-state-dot ${issue.state}`} />
            <div className="issue-body">
              <div className="issue-title">
                <span className="issue-num">#{issue.number}</span>
                {issue.title}
              </div>
              <div className="issue-meta">
                <img src={issue.authorAvatar} alt={issue.author} className="mini-avatar" />
                <span>{issue.author}</span>
                <span className="dot-sep">·</span>
                <span>{timeAgo(issue.createdAt)}</span>
                {issue.comments > 0 && (
                  <>
                    <span className="dot-sep">·</span>
                    <span>💬 {issue.comments}</span>
                  </>
                )}
                {issue.labels.map(l => (
                  <span
                    key={l.name}
                    className="issue-label"
                    style={{ background: `#${l.color}22`, color: `#${l.color}`, borderColor: `#${l.color}55` }}
                  >
                    {l.name}
                  </span>
                ))}
              </div>
            </div>
          </a>
        ))}
        {!loading && Array.isArray(issues) && issues.length === 0 && <p className="muted">No issues found.</p>}
      </div>
    </div>
  );
}
