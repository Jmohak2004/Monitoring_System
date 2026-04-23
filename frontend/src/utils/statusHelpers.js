import { STATUS_COLORS } from '../constants';

export function statusColor(run) {
  if (run.conclusion) return STATUS_COLORS[run.conclusion] || '#95a5a6';
  return STATUS_COLORS[run.status] || '#95a5a6';
}

export function statusLabel(run) {
  if (run.conclusion) return run.conclusion;
  return run.status;
}
