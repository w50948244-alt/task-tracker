// views/home.js
// --------------------------------------------------------------------------
// Vista "Inicio": saludo, racha, mensaje motivador, accesos rápidos a
// rutinas guardadas y a los récords más recientes.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError } from '../ui.js';
import { svgIcon } from '../icons.js';
import { formatDate } from '../utils.js';
import { goToTrainWithRoutine } from './train.js';

const greetingEl = document.getElementById('greeting');
const streakBadge = document.getElementById('streak-badge');
const streakCountEl = document.getElementById('streak-count');
const motivationEl = document.getElementById('home-motivation');
const summaryCardsEl = document.getElementById('summary-cards');
const summaryStreakValue = document.getElementById('summary-streak-value');
const summaryRoutineIcon = document.getElementById('summary-routine-icon');
const summaryRoutineValue = document.getElementById('summary-routine-value');
const summaryRoutineCard = document.getElementById('summary-routine-card');
const summaryWeightIcon = document.getElementById('summary-weight-icon');
const summaryWeightValue = document.getElementById('summary-weight-value');
const statsRow = document.getElementById('home-stats');
const statTotalWorkouts = document.getElementById('stat-total-workouts');
const statTotalRecords = document.getElementById('stat-total-records');
const statCurrentWeight = document.getElementById('stat-current-weight');
const skeletonEl = document.getElementById('home-skeleton');
const bodyEl = document.getElementById('home-body');
const routinesListEl = document.getElementById('home-routines');
const recordsListEl = document.getElementById('home-records');

summaryRoutineIcon.innerHTML = svgIcon('dumbbell');
summaryWeightIcon.innerHTML = svgIcon('trending');

export function updateStreakBadge() {
  streakCountEl.textContent = state.streak;
  streakBadge.hidden = state.streak <= 0;
}

// "Buenos días" antes de las 12, "Buenas tardes" hasta las 19, si no "Buenas noches".
function timeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function updateGreeting() {
  const firstName = state.profile && state.profile.name ? state.profile.name.split(' ')[0] : '';
  const greeting = timeOfDayGreeting();
  greetingEl.textContent = firstName ? `${greeting}, ${firstName} 👋` : `${greeting} 👋`;
}

// Tarjetas de resumen: racha actual, próxima rutina sugerida (la más
// reciente que guardó el usuario) y el último peso registrado.
function updateSummaryCards() {
  summaryStreakValue.textContent = state.streak > 0 ? `${state.streak} día${state.streak === 1 ? '' : 's'}` : 'Sin racha';

  const nextRoutine = state.routines[0];
  if (nextRoutine) {
    summaryRoutineValue.textContent = nextRoutine.name;
    summaryRoutineCard.style.cursor = 'pointer';
    summaryRoutineCard.onclick = () => goToTrainWithRoutine(nextRoutine);
  } else {
    summaryRoutineValue.textContent = 'Crea una rutina';
    summaryRoutineCard.style.cursor = 'default';
    summaryRoutineCard.onclick = null;
  }

  summaryWeightValue.textContent =
    state.profile && state.profile.weight_kg ? `${state.profile.weight_kg} kg` : 'Sin registrar';

  summaryCardsEl.hidden = false;
}

function trainedToday() {
  const last = state.workouts[0];
  if (!last) return false;
  return new Date(last.created_at).toDateString() === new Date().toDateString();
}

function updateMotivation() {
  let message;
  if (trainedToday()) message = '¡Ya entrenaste hoy! Descansa y recupera 💪';
  else if (state.streak >= 3) message = `Llevas ${state.streak} días seguidos. ¡No rompas la racha! 🔥`;
  else message = 'Hoy es un buen día para entrenar 💪';
  motivationEl.textContent = message;
  motivationEl.hidden = false;
}

function renderRoutines() {
  routinesListEl.innerHTML = '';
  const routines = state.routines.slice(0, 4);

  if (routines.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-hint';
    li.textContent = 'Crea tu primera rutina en la pestaña "Rutinas".';
    routinesListEl.appendChild(li);
    return;
  }

  for (const routine of routines) {
    const li = document.createElement('li');
    li.className = 'entity-item';

    const main = document.createElement('div');
    main.className = 'entity-main';
    const title = document.createElement('span');
    title.className = 'entity-title';
    title.textContent = routine.name;
    const subtitle = document.createElement('span');
    subtitle.className = 'entity-subtitle';
    subtitle.textContent = `${routine.exercises.length} ejercicios`;
    main.append(title, subtitle);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-icon-action primary';
    startBtn.innerHTML = svgIcon('play');
    startBtn.setAttribute('aria-label', `Entrenar ${routine.name}`);
    startBtn.addEventListener('click', () => goToTrainWithRoutine(routine));

    li.append(main, startBtn);
    routinesListEl.appendChild(li);
  }
}

function renderRecords() {
  recordsListEl.innerHTML = '';
  const records = state.records.slice(0, 4);

  if (records.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-hint';
    li.textContent = 'Todavía no tienes récords. ¡Entrena para conseguir el primero!';
    recordsListEl.appendChild(li);
    return;
  }

  for (const record of records) {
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
    subtitle.textContent = `${record.weight_kg} kg × ${record.reps} · ${formatDate(record.achieved_at)}`;
    main.append(title, subtitle);

    li.append(badge, main);
    recordsListEl.appendChild(li);
  }
}

function render() {
  updateGreeting();
  updateStreakBadge();
  updateMotivation();
  updateSummaryCards();

  statTotalWorkouts.textContent = state.workoutsTotal;
  statTotalRecords.textContent = state.records.length;
  statCurrentWeight.textContent =
    state.profile && state.profile.weight_kg ? `${state.profile.weight_kg} kg` : '–';
  statsRow.hidden = false;

  renderRoutines();
  renderRecords();
}

export async function activate() {
  skeletonEl.hidden = false;
  bodyEl.hidden = true;
  try {
    const [routines, records, workoutsRes] = await Promise.all([
      api.getRoutines(),
      api.getRecords(),
      api.getWorkouts(),
    ]);
    state.routines = routines;
    state.records = records;
    state.workouts = workoutsRes.items;
    state.workoutsTotal = workoutsRes.total;

    skeletonEl.hidden = true;
    bodyEl.hidden = false;
    render();
  } catch (err) {
    skeletonEl.hidden = true;
    showError(err);
  }
}
