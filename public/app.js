// app.js
// --------------------------------------------------------------------------
// Lógica del frontend en JavaScript vanilla (sin frameworks).
// Se comunica con la API REST del backend mediante fetch().
// --------------------------------------------------------------------------

// Referencias a los elementos del DOM que usaremos.
const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const priorityInput = document.getElementById('priority-input');
const dueDateInput = document.getElementById('due-date-input');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const filtersBar = document.getElementById('filters');
const statusBanner = document.getElementById('status-banner');
const stats = document.getElementById('stats');
const statPending = document.getElementById('stat-pending');
const statCompleted = document.getElementById('stat-completed');
const motivationEl = document.getElementById('motivation');
const streakEl = document.getElementById('streak');
const streakCountEl = document.getElementById('streak-count');

const PRIORITY_LABELS = { alta: 'Alta', media: 'Media', baja: 'Baja' };

// Estado en memoria: la lista de tareas, la racha y el filtro activo.
let tasks = [];
let streak = 0;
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
    retryBtn.addEventListener('click', () => loadAll());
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

// Carga las tareas y la racha desde el servidor. Se usa tanto en la carga
// inicial como al pulsar "Reintentar" tras un error.
async function loadAll() {
  setBanner('loading', 'Conectando con el servidor…');
  try {
    const [taskList, streakData] = await Promise.all([api('/api/tasks'), api('/api/streak')]);
    tasks = taskList;
    streak = streakData.streak;
    setBanner(null);
    render();
  } catch (err) {
    console.error(err);
    stats.hidden = true;
    setBanner('error', err.message, { retry: true });
  }
}

// Vuelve a pedir la racha al servidor (se llama tras completar una tarea).
async function refreshStreak() {
  try {
    const data = await api('/api/streak');
    streak = data.streak;
  } catch (err) {
    // No es crítico: si falla, simplemente se muestra la racha anterior.
    console.error('No se pudo actualizar la racha:', err);
  }
}

// Crear una tarea nueva.
async function addTask(title, priority, dueDate) {
  const created = await api('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title, priority, dueDate: dueDate || null }),
  });
  tasks.unshift(created); // la añadimos al inicio (orden: más reciente primero)
  render();
}

// Alternar el estado completada/pendiente. Si se marca como completada, deja
// que la animación de "completada" se vea antes de redibujar la lista.
async function toggleTask(id, completed, li) {
  if (completed && li) {
    li.classList.add('just-completed');
  }

  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ completed }),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));

  if (completed) {
    await refreshStreak();
    await new Promise((resolve) => setTimeout(resolve, 260)); // deja terminar la animación
  }
  render();
}

// Editar los campos de una tarea (título, prioridad y/o fecha límite).
async function editTask(id, fields) {
  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(fields),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));
  render();
}

// Borrar una tarea, con una animación de desvanecido antes de quitarla.
async function deleteTask(id, li) {
  await api(`/api/tasks/${id}`, { method: 'DELETE' });
  if (li) await animateRemoval(li);
  tasks = tasks.filter((t) => t.id !== id);
  render();
}

// Aplica la clase que dispara la transición de salida y espera a que
// termine (con un margen de seguridad por si el navegador no dispara
// "transitionend", por ejemplo si el elemento ya no es visible).
function animateRemoval(li) {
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

// --------------------------------------------------------------------------
// Fechas: helpers para comparar "hoy" usando la hora local del navegador,
// evitando desfases por zona horaria al comparar strings "AAAA-MM-DD".
// --------------------------------------------------------------------------

function localDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Normaliza due_date a "AAAA-MM-DD": es lo que debería llegar siempre desde
// el backend, pero si alguna vez llegara como timestamp completo (p. ej.
// "2020-01-01T00:00:00.000Z") esto lo sigue manejando sin romperse.
function toDateOnly(value) {
  return typeof value === 'string' ? value.slice(0, 10) : '';
}

function formatDueDate(dueDateStr) {
  const [year, month, day] = toDateOnly(dueDateStr).split('-');
  return `${day}/${month}/${year}`;
}

function isOverdue(task) {
  return Boolean(task.due_date) && !task.completed && toDateOnly(task.due_date) < localDateStr(new Date());
}

// Una tarea "se completó hoy" si su completed_at cae en el día local actual.
function isCompletedToday(task) {
  if (!task.completed_at) return false;
  return new Date(task.completed_at).toDateString() === new Date().toDateString();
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

// Mensaje motivador según cuántas tareas se completaron hoy.
function updateMotivation() {
  const completedToday = tasks.filter(isCompletedToday).length;
  let message;
  if (completedToday >= 3) message = '¡Vas muy bien! 🔥';
  else if (completedToday >= 1) message = 'Sigue así 💪';
  else message = 'Empecemos hoy';
  motivationEl.textContent = message;
  motivationEl.hidden = false;
}

// Insignia de racha: solo se muestra si hay al menos 1 día acumulado.
function updateStreakBadge() {
  streakCountEl.textContent = streak;
  streakEl.hidden = streak <= 0;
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

  updateMotivation();
  updateStreakBadge();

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
    toggleTask(task.id, checkbox.checked, li).catch(showError);
  });

  // Punto de color según la prioridad (rojo/amarillo/verde).
  const priorityDot = document.createElement('span');
  priorityDot.className = `priority-dot priority-${task.priority}`;
  priorityDot.title = `Prioridad ${PRIORITY_LABELS[task.priority] || task.priority}`;

  // Columna con el título y (si tiene) la fecha límite.
  const main = document.createElement('div');
  main.className = 'task-main';

  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Clic para editar';
  title.addEventListener('click', () => startEditing(li, task));
  main.appendChild(title);

  if (task.due_date) {
    const overdue = isOverdue(task);
    const due = document.createElement('span');
    due.className = 'task-due' + (overdue ? ' is-overdue' : '');
    due.textContent = overdue
      ? `⚠ Venció el ${formatDueDate(task.due_date)} · Atrasada`
      : `📅 Vence el ${formatDueDate(task.due_date)}`;
    main.appendChild(due);
  }

  // Botón de borrar.
  const del = document.createElement('button');
  del.className = 'btn-delete';
  del.innerHTML = '&times;';
  del.setAttribute('aria-label', 'Borrar tarea');
  del.addEventListener('click', () => {
    deleteTask(task.id, li).catch(showError);
  });

  li.append(checkbox, priorityDot, main, del);
  return li;
}

// Reemplaza el contenido de la tarea por un mini formulario en línea para
// editar título, prioridad y fecha límite, sin borrarla y crearla de nuevo.
function startEditing(li, task) {
  li.classList.add('editing');
  li.innerHTML = '';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'task-edit-input';
  titleInput.value = task.title;
  titleInput.maxLength = 500;

  const prioritySelect = document.createElement('select');
  prioritySelect.className = 'priority-select';
  for (const value of ['baja', 'media', 'alta']) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = PRIORITY_LABELS[value];
    if (value === task.priority) opt.selected = true;
    prioritySelect.appendChild(opt);
  }

  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.className = 'date-input';
  dateInput.value = toDateOnly(task.due_date);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn-save';
  saveBtn.textContent = 'Guardar';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-cancel';
  cancelBtn.textContent = 'Cancelar';

  const row1 = document.createElement('div');
  row1.className = 'edit-row';
  row1.appendChild(titleInput);

  const row2 = document.createElement('div');
  row2.className = 'edit-row';
  row2.append(prioritySelect, dateInput, saveBtn, cancelBtn);

  li.append(row1, row2);
  titleInput.focus();
  titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);

  const commit = async () => {
    const newTitle = titleInput.value.trim();
    if (!newTitle) {
      showError(new Error('El título no puede estar vacío.'));
      return;
    }
    try {
      await editTask(task.id, {
        title: newTitle,
        priority: prioritySelect.value,
        dueDate: dateInput.value || null,
      });
    } catch (err) {
      showError(err);
      render();
    }
  };

  saveBtn.addEventListener('click', commit);
  cancelBtn.addEventListener('click', () => render());
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') render();
  });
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
    await addTask(title, priorityInput.value, dueDateInput.value);
    input.value = '';
    priorityInput.value = 'media';
    dueDateInput.value = '';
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
loadAll();
