// exercise-row.js
// --------------------------------------------------------------------------
// Fila editable de "Sets / Reps (o segundos) / Kg" para un ejercicio.
// Se reutiliza tanto en el preview del generador de rutinas como en la
// pantalla de entrenar.
// --------------------------------------------------------------------------

import { MUSCLE_GROUP_COLORS } from './utils.js';

function makeNumberField(container, labelText, className, value, min, step) {
  const label = document.createElement('label');
  label.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'number';
  input.className = className;
  input.min = String(min);
  if (step) input.step = String(step);
  input.value = value;
  label.appendChild(input);
  container.appendChild(label);
  return input;
}

// ex: { exerciseId, name, muscleGroup, unit, sets, reps, weightKg }
// staggerIndex (opcional): si se pasa, la fila aparece con una animación de
// entrada retrasada según su posición, para que la lista se "construya"
// ejercicio por ejercicio en vez de aparecer toda de golpe.
export function buildExerciseEditRow(ex, staggerIndex) {
  const li = document.createElement('li');
  li.className = 'exercise-edit-item';
  li.dataset.exerciseId = ex.exerciseId ?? '';
  li.dataset.exerciseName = ex.name;

  if (staggerIndex !== undefined) {
    li.classList.add('exercise-row-enter');
    li.style.animationDelay = `${staggerIndex * 70}ms`;
  }

  const header = document.createElement('div');
  header.className = 'exercise-edit-header';
  const dot = document.createElement('span');
  dot.className = 'chip-dot';
  dot.style.background = MUSCLE_GROUP_COLORS[ex.muscleGroup] || 'var(--text-muted)';
  const title = document.createElement('span');
  title.className = 'exercise-edit-title';
  title.textContent = ex.name;
  header.append(dot, title);

  const inputs = document.createElement('div');
  inputs.className = 'exercise-edit-inputs';
  makeNumberField(inputs, 'Sets', 'input-sets', ex.sets, 1);
  makeNumberField(inputs, ex.unit === 'seconds' ? 'Segundos' : 'Reps', 'input-reps', ex.reps, 1);
  makeNumberField(inputs, 'Kg', 'input-weight', ex.weightKg, 0, 0.5);

  li.append(header, inputs);
  return li;
}

// Lee de vuelta los valores editados de una lista de filas construidas con
// buildExerciseEditRow(), en el formato que espera la API.
export function readExerciseRows(listEl) {
  return [...listEl.children].map((li) => ({
    exerciseId: li.dataset.exerciseId ? Number(li.dataset.exerciseId) : null,
    exerciseName: li.dataset.exerciseName,
    sets: Number(li.querySelector('.input-sets').value),
    reps: Number(li.querySelector('.input-reps').value),
    weightKg: Number(li.querySelector('.input-weight').value) || 0,
  }));
}
