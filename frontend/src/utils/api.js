import { API } from '../constants';

export class RateLimitError extends Error {
  constructor(hint) {
    super('GitHub API rate limit exceeded');
    this.name = 'RateLimitError';
    this.hint = hint;
  }
}

export async function apiFetch(path) {
  const res = await fetch(`${API}${path}`);
  const data = await res.json();
  if (res.status === 429) throw new RateLimitError(data.hint);
  if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
  return data;
}
