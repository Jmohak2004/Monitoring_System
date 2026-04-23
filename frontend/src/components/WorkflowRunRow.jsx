import { statusColor, statusLabel } from '../utils/statusHelpers';
import { formatDuration, timeAgo } from '../utils/formatters';

export default function WorkflowRunRow({ run }) {
  const color = statusColor(run);
  const label = statusLabel(run);
  return (
    <a className="run-row" href={run.url} target="_blank" rel="noreferrer">
      <span className="run-dot" style={{ background: color }} />
      <span className="run-name">{run.name}</span>
      <span className="run-branch">{run.branch}</span>
      <span className="run-commit">{run.commit}</span>
      <span className="run-status" style={{ color }}>{label}</span>
      <span className="run-duration">{formatDuration(run.durationSeconds)}</span>
      <span className="run-time">{timeAgo(run.createdAt)}</span>
    </a>
  );
}
