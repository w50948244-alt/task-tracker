// onboarding.js
// --------------------------------------------------------------------------
// Tutorial de bienvenida: 3-4 pasos que aparecen automáticamente solo la
// primera vez que un usuario crea su cuenta. Se puede saltar, y una vez
// visto (o saltado) no vuelve a aparecer (queda guardado en la base de
// datos, asociado al usuario).
// --------------------------------------------------------------------------

import { api } from './api.js';

const STEPS = [
  {
    emoji: '🏋️',
    title: 'Genera tu primera rutina',
    body: 'Ve a la pestaña Rutinas, elige los grupos musculares que quieres entrenar y toca "Generar rutina". La app arma automáticamente los ejercicios con sets, reps y peso sugerido según tu perfil.',
  },
  {
    emoji: '⏱️',
    title: 'Entrena con cronómetro',
    body: 'En la pestaña Entrenar, elige una rutina guardada y registra los sets, reps y kg reales que hiciste. Un cronómetro corre en vivo durante todo el entrenamiento.',
  },
  {
    emoji: '📈',
    title: 'Sigue tu progreso',
    body: 'En Progreso puedes ver la evolución de tu peso corporal en una gráfica, y tus récords personales — se detectan solos cada vez que superas tu marca anterior en un ejercicio.',
  },
  {
    emoji: '🎉',
    title: '¡Todo listo!',
    body: 'Completa tu perfil en la pestaña Perfil para que las sugerencias de rutina sean más precisas. ¡Empecemos a entrenar!',
  },
];

const modal = document.getElementById('onboarding-modal');
const emojiEl = document.getElementById('onboarding-emoji');
const titleEl = document.getElementById('onboarding-title');
const bodyEl = document.getElementById('onboarding-body');
const dotsEl = document.getElementById('onboarding-dots');
const nextBtn = document.getElementById('onboarding-next');
const skipBtn = document.getElementById('onboarding-skip');

let currentStep = 0;

function render() {
  const step = STEPS[currentStep];
  emojiEl.textContent = step.emoji;
  titleEl.textContent = step.title;
  bodyEl.textContent = step.body;
  nextBtn.textContent = currentStep === STEPS.length - 1 ? 'Empezar' : 'Siguiente';

  dotsEl.innerHTML = '';
  STEPS.forEach((_, i) => {
    const dot = document.createElement('span');
    dot.className = 'onboarding-dot' + (i === currentStep ? ' is-active' : '');
    dotsEl.appendChild(dot);
  });
}

async function finish() {
  modal.hidden = true;
  try {
    await api.completeOnboarding();
  } catch (err) {
    // No es crítico: en el peor caso, el tutorial vuelve a aparecer la
    // próxima vez. No interrumpimos al usuario por esto.
    console.error('No se pudo guardar que ya viste el tutorial:', err);
  }
}

export function startOnboarding() {
  currentStep = 0;
  render();
  modal.hidden = false;
}

export function initOnboarding() {
  nextBtn.addEventListener('click', () => {
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      render();
    } else {
      finish();
    }
  });
  skipBtn.addEventListener('click', finish);
}
