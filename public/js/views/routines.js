// views/routines.js
// --------------------------------------------------------------------------
// Vista "Rutinas": generador automático según grupos musculares + perfil,
// y la lista de rutinas ya guardadas.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError, animateRemoval } from '../ui.js';
import { svgIcon } from '../icons.js';
import { MUSCLE_GROUPS, MUSCLE_GROUP_COLORS } from '../utils.js';
import { buildExerciseEditRow, readExerciseRows } from '../exercise-row.js';
import { goToTrainWithRoutine } from './train.js';

const muscleChipsEl = document.getElementById('muscle-chips');
const generateBtn = document.getElementById('generate-btn');
const previewCard = document.getElementById('generator-preview');
const previewExercisesEl = document.getElementById('preview-exercises');
const regenerateBtn = document.getElementById('regenerate-btn');
const saveForm = document.getElementById('save-routine-form');
const routineNameInput = document.getElementById('routine-name-input');
const routinesListEl = document.getElementById('routines-list');
const routinesEmptyEl = document.getElementById('routines-empty');
const routinesSkeletonEl = document.getElementById('routines-skeleton');

let selectedGroups = [];

function renderMuscleChips() {
  muscleChipsEl.innerHTML = '';
  for (const group of MUSCLE_GROUPS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (selectedGroups.includes(group) ? ' is-active' : '');
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    dot.style.background = MUSCLE_GROUP_COLORS[group];
    chip.append(dot, document.createTextNode(group));
    chip.addEventListener('click', () => {
      selectedGroups = selectedGroups.includes(group)
        ? selectedGroups.filter((g) => g !== group)
        : [...selectedGroups, group];
      renderMuscleChips();
    });
    muscleChipsEl.appendChild(chip);
  }
}

function renderPreview(routine) {
  previewExercisesEl.innerHTML = '';
  // Cada ejercicio aparece un poco después que el anterior (ver
  // exercise-row.js), para que la rutina se sienta "construida" en vivo.
  routine.exercises.forEach((ex, index) => {
    previewExercisesEl.appendChild(buildExerciseEditRow(ex, index));
  });
  previewCard.hidden = false;
}

async function generate() {
  if (selectedGroups.length === 0) {
    showError(new Error('Elige al menos un grupo muscular.'));
    return;
  }
  try {
    const routine = await api.generateRoutine(selectedGroups);
    state.generatedRoutine = routine;
    renderPreview(routine);
  } catch (err) {
    showError(err);
  }
}

function renderSavedRoutines() {
  routinesSkeletonEl.hidden = true;
  routinesListEl.hidden = false;
  routinesListEl.innerHTML = '';
  routinesEmptyEl.hidden = state.routines.length !== 0;

  for (const routine of state.routines) {
    const li = document.createElement('li');
    li.className = 'entity-item';

    const main = document.createElement('div');
    main.className = 'entity-main';
    const title = document.createElement('span');
    title.className = 'entity-title';
    title.textContent = routine.name;
    const meta = document.createElement('div');
    meta.className = 'entity-meta';
    for (const group of routine.muscle_groups) {
      const tag = document.createElement('span');
      tag.className = 'muscle-tag';
      const dot = document.createElement('span');
      dot.className = 'muscle-tag-dot';
      dot.style.background = MUSCLE_GROUP_COLORS[group] || 'var(--text-muted)';
      tag.append(dot, document.createTextNode(group));
      meta.appendChild(tag);
    }
    main.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'entity-actions';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn-icon-action primary';
    startBtn.innerHTML = svgIcon('play');
    startBtn.setAttribute('aria-label', `Entrenar ${routine.name}`);
    startBtn.addEventListener('click', () => goToTrainWithRoutine(routine));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-icon-action danger';
    delBtn.innerHTML = svgIcon('trash');
    delBtn.setAttribute('aria-label', `Borrar ${routine.name}`);
    delBtn.addEventListener('click', async () => {
      try {
        await api.deleteRoutine(routine.id);
        await animateRemoval(li);
        state.routines = state.routines.filter((r) => r.id !== routine.id);
        renderSavedRoutines();
      } catch (err) {
        showError(err);
      }
    });

    actions.append(startBtn, delBtn);
    li.append(main, actions);
    routinesListEl.appendChild(li);
  }
}

export function init() {
  renderMuscleChips();
  document.getElementById('icon-generate').innerHTML = svgIcon('plus');
  regenerateBtn.innerHTML = svgIcon('refresh');

  generateBtn.addEventListener('click', generate);
  regenerateBtn.addEventListener('click', generate);

  saveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = routineNameInput.value.trim();
    if (!name || !state.generatedRoutine) return;
    try {
      const exercises = readExerciseRows(previewExercisesEl);
      const saved = await api.saveRoutine({
        name,
        muscleGroups: state.generatedRoutine.muscleGroups,
        exercises,
      });
      state.routines.unshift(saved);
      renderSavedRoutines();
      previewCard.hidden = true;
      saveForm.reset();
      state.generatedRoutine = null;
    } catch (err) {
      showError(err);
    }
  });
}

export async function activate() {
  routinesSkeletonEl.hidden = false;
  routinesListEl.hidden = true;
  try {
    state.routines = await api.getRoutines();
    renderSavedRoutines();
  } catch (err) {
    routinesSkeletonEl.hidden = true;
    showError(err);
  }
}
