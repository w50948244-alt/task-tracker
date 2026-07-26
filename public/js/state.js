// state.js
// --------------------------------------------------------------------------
// Estado en memoria compartido por todas las vistas (un solo objeto,
// importado por referencia en cada módulo).
// --------------------------------------------------------------------------

export const state = {
  profile: null,
  streak: 0,
  routines: [],
  records: [],
  workouts: [],
  workoutsTotal: 0,
  weightLogs: [],
  generatedRoutine: null,
};
