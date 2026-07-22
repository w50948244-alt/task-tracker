// app.js
// --------------------------------------------------------------------------
// Lógica del frontend en JavaScript vanilla (sin frameworks).
// Se comunica con la API REST del backend mediante fetch().
// --------------------------------------------------------------------------

// Referencias a los elementos del DOM que usaremos.
const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const filtersBar = document.getElementById('filters');
const statusBanner = document.getElementById('status-banner');
const stats = document.getElementById('stats');
const statPending = document.getElementById('stat-pending');
const statCompleted = document.getElementById('stat-completed');

// Estado en memoria: la lista de tareas y el filtro activo.
let tasks = [];
let currentFilter = 'all'; // 'all' | 'pending' | 'completed'

// --------------------------------------------------------------------------
// Banner de estado: carga inicial y errores de conexión con el servidor/BD.
// --------------------------------------------------------------------------

// type: 'loading' | 'error' | null (null oculta el banner).
function setBanner(type, message, { retry = false } = {}) {
  if (!type) {
    statusBanner.hidden = true;
    return;
  }

  statusBanner.hidden = false;
  statusBanner.className = `status-banner is-${type}`;
  statusBanner.innerHTML = '';

  if (type === 'loading') {
    const spinner = document.createElement('span');
    spinner.className = 'spinner';
    statusBanner.appendChild(spinner);
  }

  const text = document.createElement('span');
  text.textContent = message;
  statusBanner.appendChild(text);

  if (retry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn-retry';
    retryBtn.textContent = 'Reintentar';
    retryBtn.addEventListener('click', () => loadTasks());
    statusBanner.appendChild(retryBtn);
  }
}

// --------------------------------------------------------------------------
// Funciones de comunicación con la API
// --------------------------------------------------------------------------

// Wrapper de fetch que lanza un error con un mensaje claro tanto si el
// servidor responde con un error como si no se pudo alcanzar (red caída,
// servidor apagado, etc.).
async function api(url, options = {}) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa tu conexión.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Ocurrió un error inesperado.');
  }
  // 204 (borrado) no tiene cuerpo, devolvemos null.
  return res.status === 204 ? null : res.json();
}

// Cargar todas las tareas desde el servidor. Se usa tanto en la carga
// inicial como al pulsar "Reintentar" tras un error.
async function loadTasks() {
  setBanner('loading', 'Conectando con el servidor…');
  try {
    tasks = await api('/api/tasks');
    setBanner(null);
    render();
  } catch (err) {
    console.error(err);
    stats.hidden = true;
    setBanner('error', err.message, { retry: true });
  }
}

// Crear una tarea nueva.
async function addTask(title) {
  const created = await api('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  tasks.unshift(created); // la añadimos al inicio (orden: más reciente primero)
  render();
}

// Alternar el estado completada/pendiente.
async function toggleTask(id, completed) {
  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ completed }),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));
  render();
}

// Editar el título de una tarea.
async function editTask(id, title) {
  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));
  render();
}

// Borrar una tarea.
async function deleteTask(id) {
  await api(`/api/tasks/${id}`, { method: 'DELETE' });
  tasks = tasks.filter((t) => t.id !== id);
  render();
}

// --------------------------------------------------------------------------
// Renderizado de la interfaz
// --------------------------------------------------------------------------

// Aplica el filtro activo a la lista de tareas.
function getVisibleTasks() {
  if (currentFilter === 'pending') return tasks.filter((t) => !t.completed);
  if (currentFilter === 'completed') return tasks.filter((t) => t.completed);
  return tasks;
}

// Dibuja la lista completa a partir del estado en memoria.
function render() {
  const visible = getVisibleTasks();

  // Contador visible de tareas pendientes vs completadas.
  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.length - pendingCount;
  statPending.textContent = pendingCount;
  statCompleted.textContent = completedCount;
  stats.hidden = false;

  // Mostramos u ocultamos el mensaje de estado vacío.
  emptyState.hidden = visible.length !== 0;

  // Limpiamos la lista y la reconstruimos.
  list.innerHTML = '';
  for (const task of visible) {
    list.appendChild(createTaskElement(task));
  }
}

// Crea el elemento <li> de una tarea con sus controles.
function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = 'task-item' + (task.completed ? ' completed' : '');
  li.dataset.id = task.id;

  // Checkbox para completar/reactivar.
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.checked = task.completed;
  checkbox.setAttribute('aria-label', 'Marcar como completada');
  checkbox.addEventListener('change', () => {
    toggleTask(task.id, checkbox.checked).catch(showError);
  });

  // Título de la tarea (doble clic para editar).
  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Doble clic para editar';
  title.addEventListener('dblclick', () => startEditing(li, task));

  // Botón de borrar.
  const del = document.createElement('button');
  del.className = 'btn-delete';
  del.innerHTML = '&times;';
  del.setAttribute('aria-label', 'Borrar tarea');
  del.addEventListener('click', () => {
    deleteTask(task.id).catch(showError);
  });

  li.append(checkbox, title, del);
  return li;
}

// Convierte el título en un input editable en línea.
function startEditing(li, task) {
  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.className = 'task-edit-input';
  editInput.value = task.title;
  editInput.maxLength = 500;

  // Reemplazamos el <span> del título por el input.
  const title = li.querySelector('.task-title');
  li.replaceChild(editInput, title);
  editInput.focus();
  editInput.setSelectionRange(editInput.value.length, editInput.value.length);

  // Guarda los cambios (o cancela si el texto quedó vacío / sin cambios).
  const commit = async () => {
    const newTitle = editInput.value.trim();
    if (!newTitle || newTitle === task.title) {
      render(); // descartamos la edición y redibujamos
      return;
    }
    try {
      await editTask(task.id, newTitle);
    } catch (err) {
      showError(err);
      render();
    }
  };

  // Enter confirma, Escape cancela.
  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') editInput.blur();
    if (e.key === 'Escape') {
      editInput.value = task.title;
      render();
    }
  });
  editInput.addEventListener('blur', commit);
}

// Muestra un error puntual (crear/editar/borrar) en el banner de estado,
// sin bloquear la interfaz, y lo oculta solo unos segundos después.
function showError(err) {
  console.error(err);
  setBanner('error', err.message || 'Ocurrió un error.');
  setTimeout(() => setBanner(null), 4000);
}

// --------------------------------------------------------------------------
// Eventos de la interfaz
// --------------------------------------------------------------------------

// Enviar el formulario -> crear tarea.
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  try {
    await addTask(title);
    input.value = '';
    input.focus();
  } catch (err) {
    showError(err);
  }
});

// Cambiar de filtro al pulsar los botones.
filtersBar.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  // Actualizamos el estado visual "activo".
  filtersBar.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('is-active', b === btn);
  });
  render();
});

// Carga inicial al abrir la página.
loadTasks();
