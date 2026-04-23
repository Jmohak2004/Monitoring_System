import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/api';
import ErrorMessage from './ErrorMessage';

export default function ContributorsSection({ owner, name }) {
  const [contributors, setContributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiFetch(`/repos/${owner}/${name}/contributors`)
      .then(setContributors)
      .catch(err => setError(err))
      .finally(() => setLoading(false));
  }, [owner, name]);

  if (loading) return <p className="muted">Loading contributors…</p>;
  if (error) return <ErrorMessage error={error} />;
  if (!contributors.length) return <p className="muted">No contributor data available.</p>;

  const maxContribs = contributors[0]?.contributions || 1;

  return (
    <div className="contributors-section">
      <div className="contributors-grid">
        {contributors.slice(0, 12).map(c => (
          <a key={c.login} href={c.url} target="_blank" rel="noreferrer" className="contributor-card">
            <img src={c.avatar} alt={c.login} className="contributor-avatar" />
            <div className="contributor-info">
              <div className="contributor-login">{c.login}</div>
              <div className="contrib-bar-wrap">
                <div
                  className="contrib-bar"
                  style={{ width: `${Math.round((c.contributions / maxContribs) * 100)}%` }}
                />
              </div>
              <div className="contributor-count">{c.contributions} commits</div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
