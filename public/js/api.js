// api.js
// --------------------------------------------------------------------------
// Toda la comunicación con la API REST del backend pasa por aquí.
// --------------------------------------------------------------------------

// Wrapper de fetch: lanza un error con un mensaje claro tanto si el
// servidor responde con un error como si no se pudo alcanzar (red caída,
// servidor apagado, etc.).
async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa tu conexión.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Ocurrió un error inesperado.');
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  getAuthConfig: () => request('/api/auth/config'),
  getMe: () => request('/api/auth/me'),
  register: (email, password) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  loginWithGoogle: (credential) =>
    request('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  completeOnboarding: () => request('/api/auth/onboarding-complete', { method: 'POST' }),

  getProfile: () => request('/api/profile'),
  saveProfile: (fields) => request('/api/profile', { method: 'PUT', body: JSON.stringify(fields) }),

  getExercises: () => request('/api/exercises'),

  generateRoutine: (muscleGroups) =>
    request('/api/routines/generate', { method: 'POST', body: JSON.stringify({ muscleGroups }) }),
  getRoutines: () => request('/api/routines'),
  saveRoutine: (routine) => request('/api/routines', { method: 'POST', body: JSON.stringify(routine) }),
  deleteRoutine: (id) => request(`/api/routines/${id}`, { method: 'DELETE' }),

  getWorkouts: () => request('/api/workouts'),
  saveWorkout: (workout) => request('/api/workouts', { method: 'POST', body: JSON.stringify(workout) }),

  getWeightLogs: () => request('/api/weight-logs'),
  addWeightLog: (weightKg) => request('/api/weight-logs', { method: 'POST', body: JSON.stringify({ weightKg }) }),

  getRecords: () => request('/api/records'),
  getStreak: () => request('/api/streak'),
};
