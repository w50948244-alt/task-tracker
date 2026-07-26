// app.js
// --------------------------------------------------------------------------
// Punto de entrada del frontend: conecta la navegación con las 5 vistas y
// carga los datos globales (perfil y racha) al arrancar.
// --------------------------------------------------------------------------

import { api } from './api.js';
import { state } from './state.js';
import { showError } from './ui.js';
import { svgIcon } from './icons.js';
import { registerActivateHandlers, switchView } from './router.js';

import * as home from './views/home.js';
import * as routines from './views/routines.js';
import * as train from './views/train.js';
import * as progress from './views/progress.js';
import * as profile from './views/profile.js';

// Iconos de la barra de navegación inferior.
document.getElementById('nav-icon-home').innerHTML = svgIcon('home');
document.getElementById('nav-icon-routines').innerHTML = svgIcon('dumbbell');
document.getElementById('nav-icon-train').innerHTML = svgIcon('stopwatch');
document.getElementById('nav-icon-progress').innerHTML = svgIcon('trending');
document.getElementById('nav-icon-profile').innerHTML = svgIcon('user');

// Cada vista conecta sus propios formularios/eventos una sola vez.
routines.init();
train.init();
progress.init();
profile.init();

registerActivateHandlers({
  home: home.activate,
  routines: routines.activate,
  train: train.activate,
  progress: progress.activate,
  profile: profile.activate,
});

// Datos globales necesarios en varias vistas (saludo, racha) + primera vista.
async function bootstrap() {
  try {
    const [profileData, streakData] = await Promise.all([api.getProfile(), api.getStreak()]);
    state.profile = profileData;
    state.streak = streakData.streak;
  } catch (err) {
    showError(err);
  }
  switchView('home');
}

bootstrap();
