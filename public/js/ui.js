// ui.js
// --------------------------------------------------------------------------
// Helpers de interfaz compartidos: banner de error/éxito, animación de
// "shake" para campos inválidos, y animación de borrado de listas.
// --------------------------------------------------------------------------

const statusBanner = document.getElementById('status-banner');
let hideTimer = null;

// type: 'error' | 'success' | null (null oculta el banner).
export function setBanner(type, message, { retry, onRetry } = {}) {
  clearTimeout(hideTimer);

  if (!type) {
    statusBanner.hidden = true;
    return;
  }

  statusBanner.hidden = false;
  statusBanner.className = `status-banner is-${type}`;
  statusBanner.innerHTML = '';

  const icon = document.createElement('span');
  icon.className = 'status-banner-icon';
  icon.textContent = type === 'success' ? '✓' : '⚠';
  statusBanner.appendChild(icon);

  const text = document.createElement('span');
  text.textContent = message;
  statusBanner.appendChild(text);

  if (retry && onRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn-retry';
    retryBtn.textContent = 'Reintentar';
    retryBtn.addEventListener('click', onRetry);
    statusBanner.appendChild(retryBtn);
  }
}

// Muestra un error visible (no solo en consola) y lo oculta unos segundos
// después. Se usa en todos los fetch fallidos de la app.
export function showError(err) {
  console.error(err);
  setBanner('error', (err && err.message) || 'Ocurrió un error.');
  hideTimer = setTimeout(() => setBanner(null), 4500);
}

// Confirmación visual de que algo se guardó con éxito (ej. "✓ Perfil actualizado").
export function showSuccess(message) {
  setBanner('success', message);
  hideTimer = setTimeout(() => setBanner(null), 2500);
}

// Marca un campo como inválido con un pequeño "shake" y borde rojo. Se
// quita solo al reintentar o cuando el usuario vuelve a escribir.
export function shakeInvalid(el) {
  el.classList.add('field-invalid');
  el.classList.remove('shake');
  void el.offsetWidth; // fuerza un reflow para poder reiniciar la animación
  el.classList.add('shake');
  el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true });
}

export function clearInvalid(el) {
  el.classList.remove('field-invalid');
}

// Aplica la transición de salida a un <li> y espera a que termine (con un
// margen de seguridad por si el navegador no dispara "transitionend").
export function animateRemoval(li) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    li.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 300);
    li.classList.add('removing');
  });
}
