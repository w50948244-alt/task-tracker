// router.js
// --------------------------------------------------------------------------
// Navegación entre las 5 vistas mediante la barra inferior. Cada vista
// registra un "activate handler" que se llama cada vez que se vuelve visible
// (para refrescar sus datos).
// --------------------------------------------------------------------------

const viewEls = {
  home: document.getElementById('view-home'),
  routines: document.getElementById('view-routines'),
  train: document.getElementById('view-train'),
  progress: document.getElementById('view-progress'),
  profile: document.getElementById('view-profile'),
};

const navButtons = document.querySelectorAll('.nav-btn');

let activateHandlers = {};

export function registerActivateHandlers(handlers) {
  activateHandlers = handlers;
}

export function switchView(name) {
  if (!viewEls[name]) return;

  Object.entries(viewEls).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
  navButtons.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === name));

  if (activateHandlers[name]) activateHandlers[name]();
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});
