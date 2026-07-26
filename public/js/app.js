// app.js
// --------------------------------------------------------------------------
// Punto de entrada del frontend: revisa la sesión, muestra login o la app,
// conecta la navegación con las 5 vistas, y dispara el tutorial de
// bienvenida para usuarios nuevos.
// --------------------------------------------------------------------------

import { api } from './api.js';
import { state } from './state.js';
import { showError } from './ui.js';
import { svgIcon } from './icons.js';
import { registerActivateHandlers, switchView } from './router.js';
import { initAuth, onAuth, checkSession } from './auth.js';
import { initOnboarding, startOnboarding } from './onboarding.js';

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
initAuth();
initOnboarding();

registerActivateHandlers({
  home: home.activate,
  routines: routines.activate,
  train: train.activate,
  progress: progress.activate,
  profile: profile.activate,
});

// Se ejecuta cada vez que hay una sesión válida (al cargar la página, tras
// iniciar sesión, registrarse, o entrar con Google).
onAuth(async (user) => {
  try {
    const [profileData, streakData] = await Promise.all([api.getProfile(), api.getStreak()]);
    state.profile = profileData;
    state.streak = streakData.streak;
  } catch (err) {
    showError(err);
  }
  switchView('home');

  // El tutorial solo aparece la primera vez (queda guardado en la BD).
  if (!user.hasSeenOnboarding) {
    startOnboarding();
  }
});

checkSession();
