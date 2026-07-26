// views/train.js
// --------------------------------------------------------------------------
// Vista "Entrenar": elegir una rutina guardada, registrar sets/reps/kg
// reales con un cronómetro visible, y guardar el entrenamiento al terminar.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError } from '../ui.js';
import { svgIcon } from '../icons.js';
import { formatStopwatch } from '../utils.js';
import { buildExerciseEditRow, readExerciseRows } from '../exercise-row.js';
import { switchView } from '../router.js';

const pickerEl = document.getElementById('train-picker');
const routineListEl = document.getElementById('train-routine-list');
const trainSkeletonEl = document.getElementById('train-skeleton');
const emptyEl = document.getElementById('train-empty');
const sessionEl = document.getElementById('train-session');
const stopwatchTimeEl = document.getElementById('stopwatch-time');
const routineNameEl = document.getElementById('train-routine-name');
const exercisesEl = document.getElementById('train-exercises');
const cancelBtn = document.getElementById('cancel-workout-btn');
const finishBtn = document.getElementById('finish-workout-btn');

const celebrationModal = document.getElementById('celebration-modal');
const celebrationDuration = document.getElementById('celebration-duration');
const celebrationRecordsEl = document.getElementById('celebration-records');
const celebrationClose = document.getElementById('celebration-close');

let activeRoutine = null;
let startTime = null;
let timerInterval = null;

function renderRoutinePicker() {
  trainSkeletonEl.hidden = true;
  routineListEl.hidden = false;
  routineListEl.innerHTML = '';
  emptyEl.hidden = state.routines.length !== 0;

  for (const routine of state.routines) {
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
    startBtn.addEventListener('click', () => startSession(routine));

    li.append(main, startBtn);
    routineListEl.appendChild(li);
  }
}

function startSession(routine) {
  activeRoutine = routine;
  routineNameEl.textContent = routine.name;
  exercisesEl.innerHTML = '';
  for (const ex of routine.exercises) {
    exercisesEl.appendChild(buildExerciseEditRow(ex));
  }

  pickerEl.hidden = true;
  sessionEl.hidden = false;

  startTime = Date.now();
  updateStopwatch();
  timerInterval = setInterval(updateStopwatch, 1000);
}

function updateStopwatch() {
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  stopwatchTimeEl.textContent = formatStopwatch(elapsed);
}

function stopSession() {
  clearInterval(timerInterval);
  timerInterval = null;
  activeRoutine = null;
  sessionEl.hidden = true;
  pickerEl.hidden = false;
}

// Se llama desde otras vistas (Inicio, Rutinas) para empezar a entrenar una
// rutina directamente, cambiando a esta pestaña.
export function goToTrainWithRoutine(routine) {
  startSession(routine);
  switchView('train');
}

async function finishWorkout() {
  const durationSeconds = Math.floor((Date.now() - startTime) / 1000);
  const exercises = readExerciseRows(exercisesEl);

  finishBtn.disabled = true;
  try {
    const result = await api.saveWorkout({
      routineId: activeRoutine.id,
      routineName: activeRoutine.name,
      durationSeconds,
      exercises,
    });
    state.streak = result.streak;
    showCelebration(durationSeconds, result.newRecords);
    stopSession();
  } catch (err) {
    showError(err);
  } finally {
    finishBtn.disabled = false;
  }
}

function showCelebration(durationSeconds, newRecords) {
  celebrationDuration.textContent = `Duración: ${formatStopwatch(durationSeconds)}`;
  celebrationRecordsEl.innerHTML = '';
  for (const record of newRecords) {
    const li = document.createElement('li');
    li.className = 'celebration-record-item';
    li.textContent = `🏆 Nuevo récord: ${record.exerciseName} — ${record.weightKg} kg`;
    celebrationRecordsEl.appendChild(li);
  }
  celebrationModal.hidden = false;
}

export function init() {
  cancelBtn.addEventListener('click', () => {
    if (confirm('¿Cancelar el entrenamiento? No se guardará nada.')) {
      stopSession();
    }
  });
  finishBtn.addEventListener('click', finishWorkout);
  celebrationClose.addEventListener('click', () => {
    celebrationModal.hidden = true;
  });
}

export async function activate() {
  if (activeRoutine) return; // hay una sesión en curso: no la interrumpimos
  trainSkeletonEl.hidden = false;
  routineListEl.hidden = true;
  try {
    state.routines = await api.getRoutines();
    renderRoutinePicker();
  } catch (err) {
    trainSkeletonEl.hidden = true;
    showError(err);
  }
}
