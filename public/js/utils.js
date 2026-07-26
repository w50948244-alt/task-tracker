// utils.js
// --------------------------------------------------------------------------
// Constantes y helpers de formato compartidos por toda la app.
// --------------------------------------------------------------------------

export const MUSCLE_GROUPS = ['Pecho', 'Espalda', 'Pierna', 'Hombro', 'Brazo', 'Core', 'Cardio'];

export const MUSCLE_GROUP_COLORS = {
  Pecho: '#ef4444',
  Espalda: '#3b82f6',
  Pierna: '#8b5cf6',
  Hombro: '#f59e0b',
  Brazo: '#10b981',
  Core: '#ec4899',
  Cardio: '#06b6d4',
};

export const GOAL_LABELS = {
  ganar_musculo: 'Ganar músculo',
  perder_grasa: 'Perder grasa',
  mantenimiento: 'Mantenimiento',
};

export function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('es', { day: '2-digit', month: 'short' });
}

// Duración larga para historiales ("1h 20min", "45 min").
export function formatDuration(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${m} min`;
}

// Formato de cronómetro en vivo ("05:32" o "1:05:32").
export function formatStopwatch(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
