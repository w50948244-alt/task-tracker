// views/profile.js
// --------------------------------------------------------------------------
// Vista "Perfil": datos del usuario usados para calcular las sugerencias de
// peso/sets/reps al generar rutinas.
// --------------------------------------------------------------------------

import { api } from '../api.js';
import { state } from '../state.js';
import { showError } from '../ui.js';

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

export function init() {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      state.profile = await api.saveProfile({
        name: nameInput.value.trim(),
        age: ageInput.value,
        weightKg: weightInput.value,
        heightCm: heightInput.value,
        goal: goalInput.value,
      });
      fillForm();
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
