import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/api';
import { timeAgo } from '../utils/formatters';
import MiniBarChart from './MiniBarChart';
import ErrorMessage from './ErrorMessage';

export default function CommitsTab({ owner, name }) {
  const [commits, setCommits] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    Promise.all([
      apiFetch(`/repos/${owner}/${name}/commits`),
      apiFetch(`/repos/${owner}/${name}/activity`),
    ]).then(([c, a]) => {
      setCommits(c);
      setActivity(a);
    }).catch(err => setError(err)).finally(() => setLoading(false));
  }, [owner, name]);

  const chartData = activity.map(w => ({
    label: w.week.slice(5),
    value: w.total,
  }));

  // Group commits by author for quick top-committers view
  const byAuthor = {};
  commits.forEach(c => {
    byAuthor[c.author] = (byAuthor[c.author] || 0) + 1;
  });
  const topAuthors = Object.entries(byAuthor).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="commits-tab">
      {activity.length > 0 && (
        <div className="commits-chart-row">
          <MiniBarChart data={chartData} color="#6366f1" height={60} label="Weekly commits (last 12 weeks)" />
          {topAuthors.length > 0 && (
            <div className="top-authors">
              <div className="chart-label">Top committers (30d)</div>
              {topAuthors.map(([author, count]) => (
                <div key={author} className="top-author-row">
                  <span className="top-author-name">{author}</span>
                  <div className="top-author-bar-wrap">
                    <div
                      className="top-author-bar"
                      style={{ width: `${Math.round((count / topAuthors[0][1]) * 100)}%` }}
                    />
                  </div>
                  <span className="top-author-count">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && <p className="muted">Loading commits…</p>}
      {error && <ErrorMessage error={error} />}

      <div className="commits-list">
        {commits.map(c => (
          <a key={c.sha} href={c.url} target="_blank" rel="noreferrer" className="commit-row">
            {c.authorAvatar && <img src={c.authorAvatar} alt={c.author} className="mini-avatar" />}
            <div className="commit-body">
              <div className="commit-message">{c.message}</div>
              <div className="commit-meta">
                <span className="commit-sha">{c.sha}</span>
                <span className="dot-sep">·</span>
                <span>{c.author}</span>
                <span className="dot-sep">·</span>
                <span>{timeAgo(c.date)}</span>
              </div>
            </div>
          </a>
        ))}
        {!loading && commits.length === 0 && <p className="muted">No commits in the last 30 days.</p>}
      </div>
    </div>
  );
}
