const express = require('express');
const cors = require('cors');
const { Octokit } = require('@octokit/rest');
const client = require('prom-client');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');

// ── In-memory cache ───────────────────────────────────────────────────────────
const cache = new Map();

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { cache.delete(key); return null; }
  return entry.data;
}

function cacheSet(key, data, ttlMs) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// TTLs per route type (ms)
const TTL = {
  runs:         60  * 1000,   // 1 min  — CI status changes fast
  info:         5   * 60 * 1000,  // 5 min
  commits:      5   * 60 * 1000,
  issues:       3   * 60 * 1000,
  pulls:        3   * 60 * 1000,
  contributors: 10  * 60 * 1000,
  languages:    30  * 60 * 1000,  // 30 min — almost never changes
  activity:     10  * 60 * 1000,
};

// Detect GitHub rate-limit errors
function isRateLimit(err) {
  return err.status === 403 || err.status === 429 ||
    (err.message && err.message.toLowerCase().includes('rate limit'));
}

function rateLimitResponse(res) {
  return res.status(429).json({
    error: 'GitHub API rate limit exceeded.',
    hint: 'Add a GitHub Personal Access Token when monitoring this repo to get 5000 requests/hour instead of 60.',
    docs: 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens',
  });
}

const app = express();
app.use(cors());
app.use(express.json());

// ── Prometheus metrics ────────────────────────────────────────────────────────

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const workflowRunsTotal = new client.Counter({
  name: 'github_workflow_runs_total',
  help: 'Total workflow runs observed (by conclusion)',
  labelNames: ['repo', 'workflow', 'status', 'branch'],
  registers: [register],
});

const workflowDuration = new client.Histogram({
  name: 'github_workflow_duration_seconds',
  help: 'Duration of completed workflow runs in seconds',
  labelNames: ['repo', 'workflow', 'status'],
  buckets: [30, 60, 120, 300, 600, 1200, 1800, 3600],
  registers: [register],
});

const openPRsGauge = new client.Gauge({
  name: 'github_open_pull_requests',
  help: 'Number of open pull requests',
  labelNames: ['repo'],
  registers: [register],
});

const workflowSuccessRate = new client.Gauge({
  name: 'github_workflow_success_rate',
  help: 'Success rate of workflow runs over the last 7 days (0–1)',
  labelNames: ['repo', 'workflow'],
  registers: [register],
});

const lastBuildStatus = new client.Gauge({
  name: 'github_last_build_status',
  help: 'Status of the most recent build per workflow (1=success, 0=failure)',
  labelNames: ['repo', 'workflow', 'branch'],
  registers: [register],
});

const deploymentCount = new client.Gauge({
  name: 'github_deployments_total',
  help: 'Total deployments in the last 30 days',
  labelNames: ['repo', 'environment'],
  registers: [register],
});

const openIssuesGauge = new client.Gauge({
  name: 'github_open_issues',
  help: 'Number of open issues',
  labelNames: ['repo'],
  registers: [register],
});

const closedIssuesGauge = new client.Gauge({
  name: 'github_closed_issues',
  help: 'Number of closed issues in last 30 days',
  labelNames: ['repo'],
  registers: [register],
});

const commitCountGauge = new client.Gauge({
  name: 'github_commits_last_30d',
  help: 'Number of commits in the last 30 days',
  labelNames: ['repo'],
  registers: [register],
});

const contributorsGauge = new client.Gauge({
  name: 'github_contributors_total',
  help: 'Total number of contributors',
  labelNames: ['repo'],
  registers: [register],
});

const starsGauge = new client.Gauge({
  name: 'github_stars',
  help: 'Repository star count',
  labelNames: ['repo'],
  registers: [register],
});

const forksGauge = new client.Gauge({
  name: 'github_forks',
  help: 'Repository fork count',
  labelNames: ['repo'],
  registers: [register],
});

// ── Repo persistence ──────────────────────────────────────────────────────────

const REPOS_FILE = path.join(__dirname, 'data', 'repos.json');
let repos = [];
const seenRunIds = new Set();

function loadRepos() {
  try {
    if (fs.existsSync(REPOS_FILE)) {
      repos = JSON.parse(fs.readFileSync(REPOS_FILE, 'utf8'));
      console.log(`Loaded ${repos.length} repos from disk`);
    }
  } catch (e) {
    repos = [];
  }
}

function saveRepos() {
  try {
    fs.mkdirSync(path.dirname(REPOS_FILE), { recursive: true });
    fs.writeFileSync(REPOS_FILE, JSON.stringify(repos, null, 2));
  } catch (e) {
    console.error('Failed to save repos:', e.message);
  }
}

loadRepos();

// ── Startup metric seed (runs once on boot, then cron every 5 min) ───────────
// Delay slightly so the HTTP server is ready first
function seedMetrics() {
  if (repos.length === 0) return;
  console.log(`[startup] Seeding metrics for ${repos.length} repo(s)…`);
  updateAllMetrics().catch(console.error);
}

// ── GitHub helpers ────────────────────────────────────────────────────────────

function getOctokit(repo) {
  return new Octokit({ auth: repo?.token || process.env.GITHUB_TOKEN || undefined });
}

// ── GitHub polling ────────────────────────────────────────────────────────────

async function updateRepoMetrics(repo) {
  const octokit = getOctokit(repo);
  const repoLabel = `${repo.owner}/${repo.name}`;

  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: { workflow_runs } } = await octokit.actions.listWorkflowRunsForRepo({
      owner: repo.owner, repo: repo.name, per_page: 100, created: `>=${since}`,
    });

    const workflowStats = {};
    const latestByWorkflow = {};

    for (const run of workflow_runs) {
      const wf = run.name || 'unknown';
      if (!latestByWorkflow[wf]) latestByWorkflow[wf] = run;
      if (!workflowStats[wf]) workflowStats[wf] = { total: 0, success: 0 };

      if (run.conclusion && !seenRunIds.has(run.id)) {
        seenRunIds.add(run.id);
        workflowStats[wf].total++;
        workflowRunsTotal.inc({ repo: repoLabel, workflow: wf, status: run.conclusion, branch: run.head_branch });
        if (run.conclusion === 'success') workflowStats[wf].success++;
        if (run.created_at && run.updated_at) {
          const duration = (new Date(run.updated_at) - new Date(run.created_at)) / 1000;
          workflowDuration.observe({ repo: repoLabel, workflow: wf, status: run.conclusion }, duration);
        }
      } else if (!run.conclusion) {
        workflowStats[wf].total++;
      }
    }

    for (const [wf, stats] of Object.entries(workflowStats)) {
      const rate = stats.total > 0 ? stats.success / stats.total : 0;
      workflowSuccessRate.set({ repo: repoLabel, workflow: wf }, rate);
    }

    for (const [wf, run] of Object.entries(latestByWorkflow)) {
      const isSuccess = run.conclusion === 'success' ? 1 : run.conclusion ? 0 : -1;
      if (isSuccess !== -1) lastBuildStatus.set({ repo: repoLabel, workflow: wf, branch: run.head_branch }, isSuccess);
    }

    const { data: prs } = await octokit.pulls.list({ owner: repo.owner, repo: repo.name, state: 'open', per_page: 100 });
    openPRsGauge.set({ repo: repoLabel }, prs.length);

    try {
      const { data: deployments } = await octokit.repos.listDeployments({ owner: repo.owner, repo: repo.name, per_page: 100 });
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const envCounts = {};
      for (const d of deployments) {
        if (new Date(d.created_at).getTime() >= cutoff) {
          const env = d.environment || 'unknown';
          envCounts[env] = (envCounts[env] || 0) + 1;
        }
      }
      for (const [env, count] of Object.entries(envCounts)) deploymentCount.set({ repo: repoLabel, environment: env }, count);
    } catch { /* deployments may need extra perms */ }

    // Issues
    try {
      const { data: repoData } = await octokit.repos.get({ owner: repo.owner, repo: repo.name });
      openIssuesGauge.set({ repo: repoLabel }, repoData.open_issues_count);
      starsGauge.set({ repo: repoLabel }, repoData.stargazers_count);
      forksGauge.set({ repo: repoLabel }, repoData.forks_count);
    } catch { /* ignore */ }

    // Contributors
    try {
      const { data: contributors } = await octokit.repos.listContributors({ owner: repo.owner, repo: repo.name, per_page: 100 });
      contributorsGauge.set({ repo: repoLabel }, contributors.length);
    } catch { /* ignore */ }

    // Commits last 30 days
    try {
      const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const { data: commits } = await octokit.repos.listCommits({ owner: repo.owner, repo: repo.name, since: since30, per_page: 100 });
      commitCountGauge.set({ repo: repoLabel }, commits.length);
    } catch { /* ignore */ }

    console.log(`[${new Date().toISOString()}] Updated metrics for ${repoLabel}`);
  } catch (err) {
    console.error(`Failed to update metrics for ${repoLabel}:`, err.message);
  }
}

async function updateAllMetrics() {
  for (const repo of repos) await updateRepoMetrics(repo);
}

cron.schedule('*/5 * * * *', updateAllMetrics);

// ── Routes ────────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => res.json({ status: 'ok', repos: repos.length, cacheSize: cache.size }));

// Expose remaining GitHub rate limit
app.get('/ratelimit', async (req, res) => {
  const cfg = repos[0];
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.rateLimit.get();
    res.json({
      limit: data.rate.limit,
      remaining: data.rate.remaining,
      reset: new Date(data.rate.reset * 1000).toISOString(),
      resetIn: Math.max(0, Math.round((data.rate.reset * 1000 - Date.now()) / 60000)),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Clear in-memory cache manually
app.post('/cache/clear', (_req, res) => {
  cache.clear();
  res.json({ cleared: true });
});

app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

app.get('/repos', (_req, res) => {
  res.json(repos.map(({ id, owner, name, addedAt }) => ({ id, owner, name, addedAt })));
});

app.post('/repos', async (req, res) => {
  const { url, token } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });
  const match = url.match(/github\.com\/([^/\s]+)\/([^/\s]+)/);
  if (!match) return res.status(400).json({ error: 'Invalid GitHub URL' });
  const [, owner, rawName] = match;
  const name = rawName.replace(/\.git$/, '');
  if (repos.find(r => r.owner === owner && r.name === name)) {
    return res.status(409).json({ error: 'Repository already monitored' });
  }
  const repo = { id: Date.now().toString(), owner, name, token: token || null, addedAt: new Date().toISOString() };
  repos.push(repo);
  saveRepos();
  updateRepoMetrics(repo).catch(console.error);
  res.status(201).json({ id: repo.id, owner, name });
});

app.delete('/repos/:id', (req, res) => {
  const idx = repos.findIndex(r => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  repos.splice(idx, 1);
  saveRepos();
  res.json({ success: true });
});

// ── GitHub data routes (all consumed by the frontend) ────────────────────────

app.get('/repos/:owner/:repo/runs', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `runs:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.actions.listWorkflowRunsForRepo({ owner, repo: repoName, per_page: 25 });
    const result = data.workflow_runs.map(r => ({
      id: r.id, name: r.name, status: r.status, conclusion: r.conclusion,
      branch: r.head_branch, commit: r.head_sha?.slice(0, 7),
      createdAt: r.created_at, updatedAt: r.updated_at, url: r.html_url,
      durationSeconds: r.created_at && r.updated_at
        ? Math.round((new Date(r.updated_at) - new Date(r.created_at)) / 1000) : null,
    }));
    cacheSet(key, result, TTL.runs);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/info', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `info:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.repos.get({ owner, repo: repoName });
    const result = {
      description: data.description,
      stars: data.stargazers_count,
      forks: data.forks_count,
      watchers: data.subscribers_count,
      openIssues: data.open_issues_count,
      defaultBranch: data.default_branch,
      language: data.language,
      topics: data.topics || [],
      visibility: data.visibility,
      createdAt: data.created_at,
      pushedAt: data.pushed_at,
      license: data.license?.name || null,
      size: data.size,
    };
    cacheSet(key, result, TTL.info);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/commits', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `commits:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data } = await octokit.repos.listCommits({ owner, repo: repoName, since, per_page: 100 });
    const result = data.map(c => ({
      sha: c.sha.slice(0, 7),
      fullSha: c.sha,
      message: c.commit.message.split('\n')[0].slice(0, 80),
      author: c.commit.author?.name || c.author?.login || 'Unknown',
      authorLogin: c.author?.login || null,
      authorAvatar: c.author?.avatar_url || null,
      date: c.commit.author?.date,
      url: c.html_url,
    }));
    cacheSet(key, result, TTL.commits);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/issues', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const { state = 'open' } = req.query;
  const key = `issues:${owner}/${repoName}:${state}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.issues.listForRepo({
      owner, repo: repoName, state, per_page: 50, sort: 'updated',
    });
    const result = data.filter(i => !i.pull_request).map(i => ({
      id: i.id,
      number: i.number,
      title: i.title,
      state: i.state,
      labels: i.labels.map(l => ({ name: l.name, color: l.color })),
      author: i.user?.login,
      authorAvatar: i.user?.avatar_url,
      createdAt: i.created_at,
      updatedAt: i.updated_at,
      closedAt: i.closed_at,
      comments: i.comments,
      url: i.html_url,
    }));
    cacheSet(key, result, TTL.issues);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/pulls', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const { state = 'open' } = req.query;
  const key = `pulls:${owner}/${repoName}:${state}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.pulls.list({
      owner, repo: repoName, state, per_page: 50, sort: 'updated',
    });
    const result = data.map(pr => ({
      id: pr.id,
      number: pr.number,
      title: pr.title,
      state: pr.state,
      draft: pr.draft,
      author: pr.user?.login,
      authorAvatar: pr.user?.avatar_url,
      branch: pr.head?.ref,
      base: pr.base?.ref,
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      mergedAt: pr.merged_at,
      comments: pr.comments,
      reviewComments: pr.review_comments,
      additions: pr.additions,
      deletions: pr.deletions,
      changedFiles: pr.changed_files,
      url: pr.html_url,
    }));
    cacheSet(key, result, TTL.pulls);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/contributors', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `contributors:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.repos.listContributors({ owner, repo: repoName, per_page: 30 });
    const result = data.map(c => ({
      login: c.login,
      avatar: c.avatar_url,
      contributions: c.contributions,
      url: c.html_url,
    }));
    cacheSet(key, result, TTL.contributors);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/languages', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `languages:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.repos.listLanguages({ owner, repo: repoName });
    const total = Object.values(data).reduce((a, b) => a + b, 0);
    const result = Object.entries(data).map(([lang, bytes]) => ({
      lang,
      bytes,
      pct: total > 0 ? Math.round((bytes / total) * 1000) / 10 : 0,
    })).sort((a, b) => b.bytes - a.bytes);
    cacheSet(key, result, TTL.languages);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

app.get('/repos/:owner/:repo/activity', async (req, res) => {
  const { owner, repo: repoName } = req.params;
  const key = `activity:${owner}/${repoName}`;
  const cached = cacheGet(key);
  if (cached) return res.json(cached);
  const cfg = repos.find(r => r.owner === owner && r.name === repoName);
  const octokit = getOctokit(cfg);
  try {
    const { data } = await octokit.repos.getCommitActivityStats({ owner, repo: repoName });
    if (!data || data.length === 0) return res.json([]);
    const result = data.slice(-12).map(w => ({
      week: new Date(w.week * 1000).toISOString().slice(0, 10),
      total: w.total,
      days: w.days,
    }));
    cacheSet(key, result, TTL.activity);
    res.json(result);
  } catch (err) {
    if (isRateLimit(err)) return rateLimitResponse(res);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Backend listening on :${PORT}`);
  setTimeout(seedMetrics, 2000); // seed metrics 2s after boot
});
