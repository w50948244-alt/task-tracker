// views/progress.js
// --------------------------------------------------------------------------
// Vista "Progreso": gráfica de evolución de peso corporal, récords
// personales, y un historial breve de entrenamientos recientes.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError, showSuccess, shakeInvalid, clearInvalid } from '../ui.js';
import { renderWeightChart } from '../charts.js';
import { formatDate, formatDuration } from '../utils.js';

const spinnerEl = document.getElementById('weight-chart-spinner');
const chartEl = document.getElementById('weight-chart');
const chartEmptyEl = document.getElementById('weight-chart-empty');
const weightForm = document.getElementById('weight-form');
const weightInput = document.getElementById('weight-input');
const recordsListEl = document.getElementById('records-list');
const recordsEmptyEl = document.getElementById('records-empty');
const recordsSkeletonEl = document.getElementById('records-skeleton');
const workoutsListEl = document.getElementById('workouts-list');

function renderRecords() {
  recordsListEl.innerHTML = '';
  recordsEmptyEl.hidden = state.records.length !== 0;

  for (const record of state.records) {
    const li = document.createElement('li');
    li.className = 'entity-item';

    const badge = document.createElement('span');
    badge.className = 'record-badge';
    badge.textContent = '🏆';

    const main = document.createElement('div');
    main.className = 'entity-main';
    const title = document.createElement('span');
    title.className = 'entity-title';
    title.textContent = record.exercise_name;
    const subtitle = document.createElement('span');
    subtitle.className = 'entity-subtitle';
    subtitle.textContent = `${record.weight_kg} kg × ${record.reps} reps · ${formatDate(record.achieved_at)}`;
    main.append(title, subtitle);

    li.append(badge, main);
    recordsListEl.appendChild(li);
  }
}

function renderWorkouts() {
  workoutsListEl.innerHTML = '';

  for (const workout of state.workouts) {
    const li = document.createElement('li');
    li.className = 'entity-item';

    const main = document.createElement('div');
    main.className = 'entity-main';
    const title = document.createElement('span');
    title.className = 'entity-title';
    title.textContent = workout.routine_name;
    const subtitle = document.createElement('span');
    subtitle.className = 'entity-subtitle';
    subtitle.textContent = `${formatDate(workout.created_at)} · ${formatDuration(workout.duration_seconds)} · ${workout.exercises.length} ejercicios`;
    main.append(title, subtitle);

    li.appendChild(main);
    workoutsListEl.appendChild(li);
  }
}

async function loadWeightLogs() {
  spinnerEl.hidden = false;
  chartEl.toggleAttribute('hidden', true); // ver nota sobre SVG en charts.js
  chartEmptyEl.hidden = true;
  try {
    state.weightLogs = await api.getWeightLogs();
    renderWeightChart(chartEl, chartEmptyEl, spinnerEl, state.weightLogs);
  } catch (err) {
    spinnerEl.hidden = true;
    showError(err);
  }
}

export function init() {
  weightInput.addEventListener('input', () => clearInvalid(weightInput));

  weightForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const weightKg = Number(weightInput.value);
    if (weightInput.value === '' || Number.isNaN(weightKg) || weightKg < 1 || weightKg > 400) {
      shakeInvalid(weightInput);
      showError(new Error('Ingresa un peso válido en kg.'));
      return;
    }
    try {
      await api.addWeightLog(weightKg);
      weightInput.value = '';
      await loadWeightLogs();
      showSuccess('Peso registrado');
    } catch (err) {
      showError(err);
    }
  });
}

export async function activate() {
  recordsSkeletonEl.hidden = false;
  recordsListEl.hidden = true;
  workoutsListEl.hidden = true;
  try {
    const [records, workoutsRes] = await Promise.all([api.getRecords(), api.getWorkouts()]);
    state.records = records;
    state.workouts = workoutsRes.items;
    state.workoutsTotal = workoutsRes.total;
    recordsSkeletonEl.hidden = true;
    recordsListEl.hidden = false;
    workoutsListEl.hidden = false;
    renderRecords();
    renderWorkouts();
    await loadWeightLogs();
  } catch (err) {
    recordsSkeletonEl.hidden = true;
    showError(err);
  }
}
