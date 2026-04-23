import { useState, useEffect } from 'react';
import { API } from './constants';
import AddRepoForm from './components/AddRepoForm';
import RepoCard from './components/RepoCard';
import PrometheusDashboard from './components/PrometheusDashboard';

const PROMETHEUS_URL = import.meta.env.VITE_PROMETHEUS_URL || 'http://localhost:9090';
const GRAFANA_URL = import.meta.env.VITE_GRAFANA_URL || 'http://localhost:3000';

function useServiceStatus(url) {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    async function check() {
      try {
        const res = await fetch(url, { mode: 'no-cors', cache: 'no-store' });
        setStatus('online');
      } catch {
        setStatus('offline');
      }
    }
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [url]);

  return status;
}

function MonitoringSection() {
  const promStatus = useServiceStatus(`${PROMETHEUS_URL}/-/ready`);
  const grafanaStatus = useServiceStatus(`${GRAFANA_URL}/api/health`);

  const StatusPill = ({ status }) => (
    <span className={`status-pill ${status}`}>
      <span className="pulse" />
      {status === 'checking' ? 'Checking…' : status === 'online' ? 'Online' : 'Offline'}
    </span>
  );

  return (
    <div className="monitoring-section">
      <div className="section-header">
        <h2>Monitoring Stack</h2>
      </div>

      <div className="monitoring-status">
        {/* Prometheus card */}
        <div className="monitor-card">
          <div className="monitor-card-header">
            <div className="monitor-title">
              <span>🔥</span> Prometheus
            </div>
            <StatusPill status={promStatus} />
          </div>
          <p className="monitor-desc">
            Scrapes metrics from the backend every 30s and stores time-series data.
            Query raw metrics, alerts, and targets.
          </p>
          <div className="monitor-metrics">
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Scrape interval</span>
              <span className="monitor-metric-val">30s</span>
            </div>
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Target</span>
              <span className="monitor-metric-val">backend:3001/metrics</span>
            </div>
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Retention</span>
              <span className="monitor-metric-val">15 days</span>
            </div>
          </div>
          <a
            href={PROMETHEUS_URL}
            target="_blank"
            rel="noreferrer"
            className={`monitor-link prometheus-btn ${promStatus === 'offline' ? 'disabled' : ''}`}
          >
            Open Prometheus →
          </a>
        </div>

        {/* Grafana card */}
        <div className="monitor-card">
          <div className="monitor-card-header">
            <div className="monitor-title">
              <span>📊</span> Grafana
            </div>
            <StatusPill status={grafanaStatus} />
          </div>
          <p className="monitor-desc">
            Visualises Prometheus data with pre-built dashboards: success rates,
            build durations, PR counts, deployment frequency, and more.
          </p>
          <div className="monitor-metrics">
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Dashboard</span>
              <span className="monitor-metric-val">GitHub CI/CD</span>
            </div>
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Access</span>
              <span className="monitor-metric-val" style={{color:'#2ecc71'}}>No login required</span>
            </div>
            <div className="monitor-metric-row">
              <span className="monitor-metric-label">Auto-refresh</span>
              <span className="monitor-metric-val">30s</span>
            </div>
          </div>
          <a
            href={`${GRAFANA_URL}/d/github-cicd-v1`}
            target="_blank"
            rel="noreferrer"
            className={`monitor-link grafana-btn ${grafanaStatus === 'offline' ? 'disabled' : ''}`}
          >
            Open Dashboard →
          </a>
        </div>
      </div>

      {(promStatus === 'offline' || grafanaStatus === 'offline') && (
        <div className="setup-box">
          <h3>Start Prometheus &amp; Grafana</h3>
          <div className="setup-steps">
            <div className="setup-step">
              <span className="step-num">1</span>
              <span>If you have Docker: run the full stack</span>
            </div>
            <div className="setup-code">docker compose up prometheus grafana</div>
            <div className="setup-step">
              <span className="step-num">2</span>
              <span>If you used Homebrew (<code>brew install prometheus grafana</code>):</span>
            </div>
            <div className="setup-code">
              brew services start prometheus{'\n'}
              brew services start grafana
            </div>
            <div className="setup-step">
              <span className="step-num">3</span>
              <span>Then copy the Prometheus config so it scrapes our backend:</span>
            </div>
            <div className="setup-code">
              cp /Users/mohakjaiswal/CC/prometheus/prometheus.yml \{'\n'}
              {'  '}/opt/homebrew/etc/prometheus.yml{'\n'}
              brew services restart prometheus
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [repos, setRepos] = useState([]);
  const [loadingRepos, setLoadingRepos] = useState(true);

  useEffect(() => {
    fetch(`${API}/repos`)
      .then(r => r.json())
      .then(setRepos)
      .catch(console.error)
      .finally(() => setLoadingRepos(false));
  }, []);

  function handleAdd(repo) {
    setRepos(prev => [...prev, repo]);
  }

  function handleRemove(id) {
    setRepos(prev => prev.filter(r => r.id !== id));
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-icon">🔭</span>
            <span className="logo-text">CI/CD Monitor</span>
          </div>
          <nav className="header-links">
            <a href={PROMETHEUS_URL} target="_blank" rel="noreferrer" className="nav-link prometheus">
              🔥 Prometheus
            </a>
            <a href={`${GRAFANA_URL}/d/github-cicd-v1`} target="_blank" rel="noreferrer" className="nav-link grafana">
              📊 Grafana
            </a>
          </nav>
        </div>
      </header>

      <main className="main">
        <AddRepoForm onAdd={handleAdd} />

        <section className="repos-section">
          <div className="section-header">
            <h2>Monitored Repositories</h2>
            <span className="repo-count">{repos.length} repo{repos.length !== 1 ? 's' : ''}</span>
          </div>

          {loadingRepos && <p className="muted">Loading…</p>}

          {!loadingRepos && repos.length === 0 && (
            <div className="empty-state">
              <p>No repositories monitored yet.</p>
              <p className="muted">Add a GitHub repo above to start tracking CI/CD, commits, issues, and pull requests.</p>
            </div>
          )}

          {repos.map(repo => (
            <RepoCard key={repo.id} repo={repo} onRemove={handleRemove} />
          ))}
        </section>

        <PrometheusDashboard />

        <MonitoringSection />
      </main>
    </div>
  );
}
