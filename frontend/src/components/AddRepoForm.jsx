import { useState } from 'react';
import { API } from '../constants';

export default function AddRepoForm({ onAdd }) {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showToken, setShowToken] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API}/repos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), token: token.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add repo');
      setUrl('');
      setToken('');
      onAdd(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="add-form" onSubmit={handleSubmit}>
      <h2>Add Repository</h2>
      <div className="form-row">
        <input
          type="url"
          placeholder="https://github.com/owner/repo"
          value={url}
          onChange={e => setUrl(e.target.value)}
          required
          className="input"
        />
        <div className="token-wrapper">
          <input
            type={showToken ? 'text' : 'password'}
            placeholder="GitHub Token (optional, for private repos)"
            value={token}
            onChange={e => setToken(e.target.value)}
            className="input"
          />
          <button type="button" className="toggle-token" onClick={() => setShowToken(v => !v)}>
            {showToken ? 'Hide' : 'Show'}
          </button>
        </div>
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Adding…' : 'Monitor'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <p className="hint">
        A GitHub token is needed to monitor private repos or avoid rate limits.
        Generate one at <code>Settings → Developer Settings → Personal Access Tokens</code>.
      </p>
    </form>
  );
}
