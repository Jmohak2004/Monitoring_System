import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/api';
import { timeAgo } from '../utils/formatters';
import ErrorMessage from './ErrorMessage';

export default function PullRequestsTab({ owner, name }) {
  const [prs, setPrs] = useState([]);
  const [filter, setFilter] = useState('open');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/repos/${owner}/${name}/pulls?state=${filter}`)
      .then(setPrs)
      .catch(err => setPrs({ _error: err }))
      .finally(() => setLoading(false));
  }, [owner, name, filter]);

  return (
    <div className="prs-tab">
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
        <span className="muted" style={{ fontSize: 12 }}>{prs.length} shown</span>
      </div>

      {loading && <p className="muted">Loading…</p>}
      {prs?._error && <ErrorMessage error={prs._error} />}

      <div className="prs-list">
        {Array.isArray(prs) && prs.map(pr => (
          <a key={pr.id} href={pr.url} target="_blank" rel="noreferrer" className="pr-row">
            <span className={`pr-state-dot ${pr.mergedAt ? 'merged' : pr.state}`} />
            <div className="pr-body">
              <div className="pr-title">
                <span className="issue-num">#{pr.number}</span>
                {pr.draft && <span className="draft-badge">Draft</span>}
                {pr.title}
              </div>
              <div className="issue-meta">
                <img src={pr.authorAvatar} alt={pr.author} className="mini-avatar" />
                <span>{pr.author}</span>
                <span className="dot-sep">·</span>
                <span>{timeAgo(pr.createdAt)}</span>
                <span className="dot-sep">·</span>
                <span className="branch-pill">{pr.branch}</span>
                <span style={{ color: 'var(--muted)', fontSize: 11 }}>→ {pr.base}</span>
              </div>
              {pr.additions != null && (
                <div className="pr-diff-stat">
                  <span className="diff-add">+{pr.additions}</span>
                  <span className="diff-del">−{pr.deletions}</span>
                  <span className="diff-files">{pr.changedFiles} file{pr.changedFiles !== 1 ? 's' : ''}</span>
                </div>
              )}
            </div>
          </a>
        ))}
        {!loading && Array.isArray(prs) && prs.length === 0 && <p className="muted">No pull requests found.</p>}
      </div>
    </div>
  );
}
