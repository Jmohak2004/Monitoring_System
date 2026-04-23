export const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export const STATUS_COLORS = {
  success: '#2ecc71',
  failure: '#e74c3c',
  cancelled: '#e67e22',
  skipped: '#95a5a6',
  in_progress: '#3498db',
  queued: '#9b59b6',
  waiting: '#f39c12',
};
