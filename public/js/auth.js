// auth.js
// --------------------------------------------------------------------------
// Pantalla de acceso (login/registro), Google Sign-In condicional, y
// cierre de sesión. Controla cuándo se muestra la app vs. la pantalla de
// acceso.
// --------------------------------------------------------------------------

import { api } from './api.js';
import { showError, showSuccess, shakeInvalid, clearInvalid } from './ui.js';

const authScreen = document.getElementById('auth-screen');
const appRoot = document.getElementById('app-root');
const authForm = document.getElementById('auth-form');
const emailInput = document.getElementById('auth-email');
const passwordInput = document.getElementById('auth-password');
const submitBtn = document.getElementById('auth-submit-btn');
const subtitleEl = document.getElementById('auth-subtitle');
const toggleTextEl = document.getElementById('auth-toggle-text');
const toggleBtn = document.getElementById('auth-toggle-btn');
const googleBtnContainer = document.getElementById('google-btn-container');
const authDivider = document.getElementById('auth-divider');
const logoutBtn = document.getElementById('logout-btn');
const accountEmailEl = document.getElementById('account-email');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let mode = 'login'; // 'login' | 'register'
let onAuthenticated = null; // callback que registra app.js

function setMode(newMode) {
  mode = newMode;
  const isLogin = mode === 'login';
  subtitleEl.textContent = isLogin ? 'Inicia sesión para continuar' : 'Crea tu cuenta para empezar';
  submitBtn.textContent = isLogin ? 'Iniciar sesión' : 'Crear cuenta';
  toggleTextEl.textContent = isLogin ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?';
  toggleBtn.textContent = isLogin ? 'Crear cuenta' : 'Iniciar sesión';
  passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';

  // Si el botón de Google ya se dibujó, lo regeneramos con el texto correcto
  // ("Continuar con Google" vs. "Registrarse con Google").
  if (googleClientIdCache) renderGoogleButton(googleClientIdCache);
}

function showAuthScreen() {
  authScreen.hidden = false;
  appRoot.hidden = true;
}

function hideAuthScreen() {
  authScreen.hidden = true;
  appRoot.hidden = false;
}

async function handleAuthenticated(user) {
  hideAuthScreen();
  accountEmailEl.textContent = user.email;
  if (onAuthenticated) await onAuthenticated(user);
}

// Registrado por app.js: se llama cada vez que hay una sesión válida
// (al cargar la página, al iniciar sesión, al registrarse o vía Google).
export function onAuth(callback) {
  onAuthenticated = callback;
}

// Se llama al arrancar la app: revisa si ya hay una sesión activa.
export async function checkSession() {
  try {
    const user = await api.getMe();
    if (user) {
      await handleAuthenticated(user);
      return user;
    }
  } catch (err) {
    showError(err);
  }
  showAuthScreen();
  return null;
}

let googleClientIdCache = null;

function renderGoogleButton(clientId) {
  if (!window.google || !window.google.accounts || !window.google.accounts.id) return;

  window.google.accounts.id.initialize({
    client_id: clientId,
    callback: async (response) => {
      try {
        const user = await api.loginWithGoogle(response.credential);
        showSuccess('✓ Sesión iniciada con Google');
        await handleAuthenticated(user);
      } catch (err) {
        showError(err);
      }
    },
  });

  googleBtnContainer.innerHTML = '';
  googleBtnContainer.hidden = false;
  authDivider.hidden = false;
  window.google.accounts.id.renderButton(googleBtnContainer, {
    theme: 'filled_black',
    size: 'large',
    shape: 'pill',
    width: 320,
    text: mode === 'login' ? 'signin_with' : 'signup_with',
  });
}

// Consulta si el servidor tiene GOOGLE_CLIENT_ID configurado. Si no, el
// botón de Google se queda oculto y el login normal por correo sigue
// funcionando sin problema.
async function initGoogleButton() {
  try {
    const config = await api.getAuthConfig();
    if (!config.googleClientId) return;
    googleClientIdCache = config.googleClientId;

    // El script de Google puede tardar un instante en cargar (async/defer).
    if (window.google && window.google.accounts) {
      renderGoogleButton(googleClientIdCache);
    } else {
      window.addEventListener('load', () => renderGoogleButton(googleClientIdCache), { once: true });
    }
  } catch (err) {
    console.error('No se pudo inicializar Google Sign-In:', err);
  }
}

export function initAuth() {
  setMode('login');
  initGoogleButton();

  toggleBtn.addEventListener('click', () => {
    setMode(mode === 'login' ? 'register' : 'login');
    clearInvalid(emailInput);
    clearInvalid(passwordInput);
  });

  emailInput.addEventListener('input', () => clearInvalid(emailInput));
  passwordInput.addEventListener('input', () => clearInvalid(passwordInput));

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let valid = true;
    if (!EMAIL_RE.test(email)) {
      shakeInvalid(emailInput);
      valid = false;
    }
    if (password.length < 8) {
      shakeInvalid(passwordInput);
      valid = false;
    }
    if (!valid) {
      showError(new Error('Revisa los campos marcados en rojo.'));
      return;
    }

    submitBtn.disabled = true;
    try {
      const user = mode === 'login' ? await api.login(email, password) : await api.register(email, password);
      showSuccess(mode === 'login' ? '✓ Sesión iniciada' : '✓ Cuenta creada');
      await handleAuthenticated(user);
    } catch (err) {
      showError(err);
    } finally {
      submitBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await api.logout();
    } catch (err) {
      console.error(err);
    }
    authForm.reset();
    setMode('login');
    showAuthScreen();
  });
}
