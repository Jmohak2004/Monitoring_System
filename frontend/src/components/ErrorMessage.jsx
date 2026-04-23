import { RateLimitError } from '../utils/api';

export default function ErrorMessage({ error }) {
  if (!error) return null;

  if (error instanceof RateLimitError || error?.name === 'RateLimitError' ||
      (typeof error === 'string' && error.toLowerCase().includes('rate limit'))) {
    return (
      <div className="rate-limit-banner">
        <div className="rl-icon">⏱</div>
        <div className="rl-body">
          <div className="rl-title">GitHub API rate limit reached</div>
          <div className="rl-desc">
            Unauthenticated requests are limited to <strong>60/hour</strong>.
            Add a GitHub Personal Access Token when monitoring this repo to get <strong>5,000/hour</strong>.
          </div>
          <div className="rl-hint">
            Remove this repo and re-add it with a token, or wait for the limit to reset.
            <a
              href="https://github.com/settings/tokens/new?scopes=repo,read:user&description=CI-CD-Monitor"
              target="_blank"
              rel="noreferrer"
              className="rl-token-link"
            >
              Generate a token →
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <p className="error">⚠ {error?.message || String(error)}</p>;
}
