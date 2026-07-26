// views/profile.js
// --------------------------------------------------------------------------
// Vista "Perfil": datos del usuario usados para calcular las sugerencias de
// peso/sets/reps al generar rutinas.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError, showSuccess, shakeInvalid, clearInvalid } from '../ui.js';

const form = document.getElementById('profile-form');
const nameInput = document.getElementById('profile-name');
const ageInput = document.getElementById('profile-age');
const weightInput = document.getElementById('profile-weight');
const heightInput = document.getElementById('profile-height');
const goalInput = document.getElementById('profile-goal');

function fillForm() {
  const p = state.profile || {};
  nameInput.value = p.name || '';
  ageInput.value = p.age ?? '';
  weightInput.value = p.weight_kg ?? '';
  heightInput.value = p.height_cm ?? '';
  goalInput.value = p.goal || '';
}

// Valida un campo numérico opcional (vacío = válido, "sin dato"). Si es
// inválido, lo marca con el shake rojo y devuelve false.
function validateRange(input, min, max, { integer = false } = {}) {
  clearInvalid(input);
  if (input.value === '') return true;
  const value = Number(input.value);
  if (Number.isNaN(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    shakeInvalid(input);
    return false;
  }
  return true;
}

export function init() {
  // Quita el estado de "inválido" en cuanto el usuario vuelve a escribir.
  for (const input of [ageInput, weightInput, heightInput]) {
    input.addEventListener('input', () => clearInvalid(input));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const ageOk = validateRange(ageInput, 10, 100, { integer: true });
    const weightOk = validateRange(weightInput, 1, 400);
    const heightOk = validateRange(heightInput, 1, 260);
    if (!ageOk || !weightOk || !heightOk) {
      showError(new Error('Revisa los campos marcados en rojo.'));
      return;
    }

    try {
      state.profile = await api.saveProfile({
        name: nameInput.value.trim(),
        age: ageInput.value,
        weightKg: weightInput.value,
        heightCm: heightInput.value,
        goal: goalInput.value,
      });
      fillForm();
      showSuccess('✓ Perfil actualizado');
    } catch (err) {
      showError(err);
    }
  });
}

export async function activate() {
  try {
    state.profile = await api.getProfile();
    fillForm();
  } catch (err) {
    showError(err);
  }
}
