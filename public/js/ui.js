// ui.js
// --------------------------------------------------------------------------
// Helpers de interfaz compartidos: banner de error y animación de borrado.
// --------------------------------------------------------------------------

const statusBanner = document.getElementById('status-banner');

// type: 'error' | null (null oculta el banner).
export function setBanner(type, message, { retry, onRetry } = {}) {
  if (!type) {
    statusBanner.hidden = true;
    return;
  }

  statusBanner.hidden = false;
  statusBanner.innerHTML = '';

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

// Muestra un error puntual en el banner y lo oculta solo unos segundos después.
export function showError(err) {
  console.error(err);
  setBanner('error', err.message || 'Ocurrió un error.');
  setTimeout(() => setBanner(null), 4000);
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
