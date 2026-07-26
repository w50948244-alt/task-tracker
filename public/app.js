// app.js
// --------------------------------------------------------------------------
// Lógica del frontend en JavaScript vanilla (sin frameworks).
// Se comunica con la API REST del backend mediante fetch().
// --------------------------------------------------------------------------

// ============================================================
// Iconos: SVGs inline simples (sin librerías externas).
// ============================================================
const ICON_PATHS = {
  trash:
    '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22V15"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M4.93 19.07l1.41-1.41"/><path d="M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  barChart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  x: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
};

function svgIcon(name) {
  return `<svg viewBox="0 0 24 24">${ICON_PATHS[name] || ''}</svg>`;
}

const PRIORITY_LABELS = { alta: 'Alta', media: 'Media', baja: 'Baja' };
const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const COLOR_SWATCHES = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#ec4899', '#06b6d4', '#84cc16'];

// ============================================================
// Referencias al DOM
// ============================================================
const themeToggleBtn = document.getElementById('theme-toggle');

const motivationEl = document.getElementById('motivation');
const streakEl = document.getElementById('streak');
const streakCountEl = document.getElementById('streak-count');
const statusBanner = document.getElementById('status-banner');

const viewTasks = document.getElementById('view-tasks');
const viewStats = document.getElementById('view-stats');
const navButtons = document.querySelectorAll('.nav-btn');

const stats = document.getElementById('stats');
const statPending = document.getElementById('stat-pending');
const statCompleted = document.getElementById('stat-completed');

const searchField = document.getElementById('search-field');
const searchInput = document.getElementById('search-input');

const categoryChipsEl = document.getElementById('category-chips');

const taskForm = document.getElementById('task-form');
const input = document.getElementById('task-input');
const priorityInput = document.getElementById('priority-input');
const dueDateInput = document.getElementById('due-date-input');
const categoryInput = document.getElementById('category-input');
const categorySelectDot = document.getElementById('category-select-dot');

const filtersBar = document.getElementById('filters');
const skeletonList = document.getElementById('skeleton-list');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const emptyTitleEl = document.getElementById('empty-title');
const emptySubtitleEl = document.getElementById('empty-subtitle');

const chartSpinner = document.getElementById('chart-spinner');
const weekChartSvg = document.getElementById('week-chart');
const chartEmptyEl = document.getElementById('chart-empty');
const categorySummaryEl = document.getElementById('category-summary');

const categoryModal = document.getElementById('category-modal');
const categoryModalCloseBtn = document.getElementById('category-modal-close');
const categoryManageListEl = document.getElementById('category-manage-list');
const categoryForm = document.getElementById('category-form');
const categoryNameInput = document.getElementById('category-name-input');
const colorSwatchesEl = document.getElementById('color-swatches');

// ============================================================
// Estado en memoria
// ============================================================
let tasks = [];
let categories = [];
let streak = 0;
let currentFilter = 'all'; // 'all' | 'pending' | 'completed'
let currentCategoryFilter = 'all'; // 'all' | id de categoría
let searchQuery = '';
let selectedSwatchColor = COLOR_SWATCHES[0];
let statsLoaded = false;
let weeklyStats = null;

// ============================================================
// Tema claro/oscuro (con persistencia en localStorage)
// ============================================================
function getTheme() {
  return document.documentElement.getAttribute('data-theme') || 'dark';
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  // Mostramos el icono del modo AL QUE SE CAMBIARÍA al volver a pulsar.
  themeToggleBtn.innerHTML = svgIcon(theme === 'dark' ? 'sun' : 'moon');
}

themeToggleBtn.addEventListener('click', () => setTheme(getTheme() === 'dark' ? 'light' : 'dark'));

// ============================================================
// Banner de error de conexión (con botón de reintentar)
// ============================================================
function setBanner(type, message, { retry = false } = {}) {
  if (!type) {
    statusBanner.hidden = true;
    return;
  }

  statusBanner.hidden = false;
  statusBanner.innerHTML = '';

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

function showError(err) {
  console.error(err);
  setBanner('error', err.message || 'Ocurrió un error.');
  setTimeout(() => setBanner(null), 4000);
}

// ============================================================
// Comunicación con la API
// ============================================================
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
  return res.status === 204 ? null : res.json();
}

function showSkeleton(show) {
  skeletonList.hidden = !show;
  list.hidden = show;
}

// Revela toda la interfaz principal (oculta hasta que hay datos cargados).
function revealMainUI() {
  stats.hidden = false;
  searchField.hidden = false;
  categoryChipsEl.hidden = false;
  taskForm.hidden = false;
  filtersBar.hidden = false;
  list.hidden = false;
}

// Carga tareas, categorías y racha. Se usa en el arranque y al reintentar.
async function loadAll() {
  showSkeleton(true);
  setBanner(null);
  try {
    const [taskList, categoryList, streakData] = await Promise.all([
      api('/api/tasks'),
      api('/api/categories'),
      api('/api/streak'),
    ]);
    tasks = taskList;
    categories = categoryList;
    streak = streakData.streak;
    showSkeleton(false);
    revealMainUI();
    render();
  } catch (err) {
    console.error(err);
    showSkeleton(false);
    setBanner('error', err.message, { retry: true });
  }
}

async function refreshStreak() {
  try {
    const data = await api('/api/streak');
    streak = data.streak;
  } catch (err) {
    console.error('No se pudo actualizar la racha:', err);
  }
}

// ============================================================
// CRUD de tareas
// ============================================================
async function addTask(title, priority, dueDate, categoryId) {
  const created = await api('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title, priority, dueDate: dueDate || null, categoryId: categoryId || null }),
  });
  tasks.unshift(created);
  render();
}

// Al completar, marca visualmente el ítem antes de esperar la respuesta del
// servidor, para que la animación de "completada" se vea con fluidez.
async function toggleTask(id, completed, li) {
  if (li) {
    li.classList.toggle('completed', completed);
    if (completed) li.classList.add('just-completed');
  }

  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ completed }),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));

  if (completed) {
    statsLoaded = false; // la gráfica semanal quedó desactualizada
    await refreshStreak();
    await new Promise((resolve) => setTimeout(resolve, 500)); // deja terminar la animación
  }
  render();
}

async function editTask(id, fields) {
  const updated = await api(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(fields),
  });
  tasks = tasks.map((t) => (t.id === id ? updated : t));
  render();
}

async function deleteTask(id, li) {
  await api(`/api/tasks/${id}`, { method: 'DELETE' });
  if (li) await animateRemoval(li);
  tasks = tasks.filter((t) => t.id !== id);
  render();
}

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

// ============================================================
// CRUD de categorías
// ============================================================
async function createCategory(name, color) {
  const created = await api('/api/categories', {
    method: 'POST',
    body: JSON.stringify({ name, color }),
  });
  categories.push(created);
  categories.sort((a, b) => a.name.localeCompare(b.name));
  render();
}

async function deleteCategory(id) {
  await api(`/api/categories/${id}`, { method: 'DELETE' });
  categories = categories.filter((c) => c.id !== id);
  // Reflejamos en memoria que esas tareas quedaron sin categoría, sin
  // esperar a recargar todo desde el servidor.
  tasks = tasks.map((t) =>
    t.category_id === id ? { ...t, category_id: null, category_name: null, category_color: null } : t
  );
  if (String(currentCategoryFilter) === String(id)) currentCategoryFilter = 'all';
  renderCategoryManageList();
  render();
}

// ============================================================
// Fechas: helpers para comparar "hoy" usando la hora local del navegador.
// ============================================================
function localDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Normaliza a "AAAA-MM-DD" incluso si llegara como timestamp completo.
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

function isCompletedToday(task) {
  if (!task.completed_at) return false;
  return new Date(task.completed_at).toDateString() === new Date().toDateString();
}

// ============================================================
// Renderizado: vista de tareas
// ============================================================
function getVisibleTasks() {
  const query = searchQuery.trim().toLowerCase();
  return tasks.filter((t) => {
    if (currentFilter === 'pending' && t.completed) return false;
    if (currentFilter === 'completed' && !t.completed) return false;
    if (currentCategoryFilter !== 'all' && String(t.category_id) !== String(currentCategoryFilter)) return false;
    if (query && !t.title.toLowerCase().includes(query)) return false;
    return true;
  });
}

function updateMotivation() {
  const completedToday = tasks.filter(isCompletedToday).length;
  let message;
  if (completedToday >= 3) message = '¡Vas muy bien! 🔥';
  else if (completedToday >= 1) message = 'Sigue así 💪';
  else message = 'Empecemos hoy';
  motivationEl.textContent = message;
  motivationEl.hidden = false;
}

function updateStreakBadge() {
  streakCountEl.textContent = streak;
  streakEl.hidden = streak <= 0;
}

function updateEmptyState(visibleCount) {
  emptyState.hidden = visibleCount !== 0;
  if (visibleCount !== 0) return;

  if (tasks.length === 0) {
    emptyTitleEl.textContent = 'No hay tareas todavía';
    emptySubtitleEl.textContent = '¡Agrega la primera y comienza tu racha! 🚀';
  } else {
    emptyTitleEl.textContent = 'Sin resultados';
    emptySubtitleEl.textContent = 'Prueba con otra búsqueda o quita algún filtro.';
  }
}

// Mantiene el <select> de categoría del formulario sincronizado con la
// lista de categorías actual, conservando la selección si sigue existiendo.
function populateCategorySelect() {
  const current = categoryInput.value;
  categoryInput.innerHTML = '';
  categoryInput.appendChild(new Option('Sin categoría', ''));
  for (const cat of categories) {
    categoryInput.appendChild(new Option(cat.name, cat.id));
  }
  if ([...categoryInput.options].some((o) => o.value === current)) {
    categoryInput.value = current;
  }
  updateCategorySelectDot();
}

function updateCategorySelectDot() {
  const selected = categories.find((c) => String(c.id) === categoryInput.value);
  categorySelectDot.style.background = selected ? selected.color : 'var(--text-muted)';
}

categoryInput.addEventListener('change', updateCategorySelectDot);

function renderCategoryChips() {
  categoryChipsEl.innerHTML = '';

  const allChip = document.createElement('button');
  allChip.type = 'button';
  allChip.className = 'chip' + (currentCategoryFilter === 'all' ? ' is-active' : '');
  allChip.textContent = 'Todas';
  allChip.addEventListener('click', () => {
    currentCategoryFilter = 'all';
    render();
  });
  categoryChipsEl.appendChild(allChip);

  for (const cat of categories) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (String(currentCategoryFilter) === String(cat.id) ? ' is-active' : '');
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    dot.style.background = cat.color;
    chip.append(dot, document.createTextNode(cat.name));
    chip.addEventListener('click', () => {
      currentCategoryFilter = cat.id;
      render();
    });
    categoryChipsEl.appendChild(chip);
  }

  const manageChip = document.createElement('button');
  manageChip.type = 'button';
  manageChip.className = 'chip chip-manage';
  manageChip.innerHTML = svgIcon('plus');
  manageChip.setAttribute('aria-label', 'Gestionar categorías');
  manageChip.addEventListener('click', openCategoryModal);
  categoryChipsEl.appendChild(manageChip);
}

function render() {
  const visible = getVisibleTasks();

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.length - pendingCount;
  statPending.textContent = pendingCount;
  statCompleted.textContent = completedCount;

  updateMotivation();
  updateStreakBadge();
  renderCategoryChips();
  populateCategorySelect();
  updateEmptyState(visible.length);

  list.innerHTML = '';
  for (const task of visible) {
    list.appendChild(createTaskElement(task));
  }
}

function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = 'task-item' + (task.completed ? ' completed' : '');
  li.dataset.id = task.id;

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'check-btn';
  checkBtn.innerHTML = svgIcon('check');
  checkBtn.setAttribute('aria-label', task.completed ? 'Marcar como pendiente' : 'Marcar como completada');
  checkBtn.addEventListener('click', () => {
    toggleTask(task.id, !task.completed, li).catch(showError);
  });

  const priorityBadge = document.createElement('span');
  priorityBadge.className = `priority-badge priority-${task.priority}`;
  priorityBadge.innerHTML = svgIcon('flag');
  priorityBadge.title = `Prioridad ${PRIORITY_LABELS[task.priority] || task.priority}`;

  const main = document.createElement('div');
  main.className = 'task-main';

  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Clic para editar';
  title.addEventListener('click', () => startEditing(li, task));
  main.appendChild(title);

  if (task.due_date || task.category_name) {
    const meta = document.createElement('div');
    meta.className = 'task-meta';

    if (task.due_date) {
      const overdue = isOverdue(task);
      const due = document.createElement('span');
      due.className = 'task-due' + (overdue ? ' is-overdue' : '');
      due.innerHTML = svgIcon('calendar');
      const dueText = document.createElement('span');
      dueText.textContent = overdue
        ? `Venció ${formatDueDate(task.due_date)} · Atrasada`
        : formatDueDate(task.due_date);
      due.appendChild(dueText);
      meta.appendChild(due);
    }

    if (task.category_name) {
      const badge = document.createElement('span');
      badge.className = 'category-badge';
      const dot = document.createElement('span');
      dot.className = 'chip-dot';
      dot.style.background = task.category_color;
      badge.append(dot, document.createTextNode(task.category_name));
      meta.appendChild(badge);
    }

    main.appendChild(meta);
  }

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn-delete';
  del.innerHTML = svgIcon('trash');
  del.setAttribute('aria-label', 'Borrar tarea');
  del.addEventListener('click', () => {
    deleteTask(task.id, li).catch(showError);
  });

  li.append(checkBtn, priorityBadge, main, del);
  return li;
}

// Construye un campo <select>/<input> con un icono a la izquierda, para
// usarlo en el mini formulario de edición en línea.
function buildFieldWithIcon(iconName, controlEl, extraClass) {
  const label = document.createElement('label');
  label.className = 'field-with-icon';
  const icon = document.createElement('span');
  icon.className = 'field-icon' + (extraClass ? ` ${extraClass}` : '');
  if (iconName) icon.innerHTML = svgIcon(iconName);
  label.append(icon, controlEl);
  return { label, icon };
}

// Reemplaza el contenido de la tarea por un mini formulario en línea para
// editar título, prioridad, fecha límite y categoría, sin borrarla.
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
    const opt = new Option(PRIORITY_LABELS[value], value, false, value === task.priority);
    prioritySelect.appendChild(opt);
  }
  const priorityField = buildFieldWithIcon('flag', prioritySelect).label;

  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.className = 'date-input';
  dateInput.value = toDateOnly(task.due_date);
  const dateField = buildFieldWithIcon('calendar', dateInput).label;

  const categorySelect = document.createElement('select');
  categorySelect.className = 'category-select';
  categorySelect.appendChild(new Option('Sin categoría', ''));
  for (const cat of categories) {
    categorySelect.appendChild(new Option(cat.name, cat.id, false, task.category_id === cat.id));
  }
  const categoryFieldResult = buildFieldWithIcon(null, categorySelect, 'category-dot');
  const updateEditCategoryDot = () => {
    const selected = categories.find((c) => String(c.id) === categorySelect.value);
    categoryFieldResult.icon.style.background = selected ? selected.color : 'var(--text-muted)';
  };
  categorySelect.addEventListener('change', updateEditCategoryDot);
  updateEditCategoryDot();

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
  row2.append(priorityField, dateField, categoryFieldResult.label);

  const row3 = document.createElement('div');
  row3.className = 'edit-row';
  row3.append(saveBtn, cancelBtn);

  li.append(row1, row2, row3);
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
        categoryId: categorySelect.value || null,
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

// ============================================================
// Modal: gestionar categorías (crear / borrar)
// ============================================================
function renderColorSwatches() {
  colorSwatchesEl.innerHTML = '';
  for (const color of COLOR_SWATCHES) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'color-swatch';
    swatch.style.background = color;
    swatch.dataset.color = color;
    swatch.setAttribute('aria-label', `Color ${color}`);
    swatch.addEventListener('click', () => {
      selectedSwatchColor = color;
      highlightSelectedSwatch();
    });
    colorSwatchesEl.appendChild(swatch);
  }
  highlightSelectedSwatch();
}

function highlightSelectedSwatch() {
  colorSwatchesEl.querySelectorAll('.color-swatch').forEach((el) => {
    el.classList.toggle('is-selected', el.dataset.color === selectedSwatchColor);
  });
}

function renderCategoryManageList() {
  categoryManageListEl.innerHTML = '';
  if (categories.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'category-manage-empty';
    empty.textContent = 'Todavía no creaste categorías.';
    categoryManageListEl.appendChild(empty);
    return;
  }
  for (const cat of categories) {
    const li = document.createElement('li');
    li.className = 'category-manage-item';
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    dot.style.background = cat.color;
    const name = document.createElement('span');
    name.className = 'category-manage-name';
    name.textContent = cat.name;
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-delete-small';
    delBtn.innerHTML = svgIcon('trash');
    delBtn.setAttribute('aria-label', `Borrar categoría ${cat.name}`);
    delBtn.addEventListener('click', () => deleteCategory(cat.id).catch(showError));
    li.append(dot, name, delBtn);
    categoryManageListEl.appendChild(li);
  }
}

function openCategoryModal() {
  renderCategoryManageList();
  categoryModal.hidden = false;
}

function closeCategoryModal() {
  categoryModal.hidden = true;
  categoryForm.reset();
  selectedSwatchColor = COLOR_SWATCHES[0];
  highlightSelectedSwatch();
}

categoryModalCloseBtn.addEventListener('click', closeCategoryModal);
categoryModal.addEventListener('click', (e) => {
  if (e.target === categoryModal) closeCategoryModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !categoryModal.hidden) closeCategoryModal();
});

categoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = categoryNameInput.value.trim();
  if (!name) return;
  try {
    await createCategory(name, selectedSwatchColor);
    renderCategoryManageList();
    categoryForm.reset();
    selectedSwatchColor = COLOR_SWATCHES[0];
    highlightSelectedSwatch();
  } catch (err) {
    showError(err);
  }
});

// ============================================================
// Vista de estadísticas
// ============================================================
async function loadStats() {
  if (statsLoaded) {
    renderWeekChart(weeklyStats);
    renderCategorySummary();
    return;
  }
  chartSpinner.hidden = false;
  weekChartSvg.hidden = true;
  chartEmptyEl.hidden = true;
  try {
    weeklyStats = await api('/api/stats');
    statsLoaded = true;
    renderWeekChart(weeklyStats);
    renderCategorySummary();
  } catch (err) {
    chartSpinner.hidden = true;
    chartEmptyEl.hidden = false;
    chartEmptyEl.textContent = 'No se pudo cargar la estadística: ' + err.message;
  }
}

function renderWeekChart(data) {
  chartSpinner.hidden = true;
  const total = data.reduce((sum, d) => sum + d.count, 0);

  if (total === 0) {
    weekChartSvg.hidden = true;
    chartEmptyEl.hidden = false;
    chartEmptyEl.textContent = 'Todavía no completaste tareas esta semana.';
    return;
  }

  chartEmptyEl.hidden = true;
  weekChartSvg.hidden = false;
  weekChartSvg.innerHTML = '';

  const svgNs = 'http://www.w3.org/2000/svg';
  const width = 280;
  const barAreaHeight = 100;
  const barAreaBottom = 120;
  const gap = 12;
  const barWidth = (width - gap * (data.length + 1)) / data.length;
  const maxCount = Math.max(...data.map((d) => d.count), 1);

  data.forEach((d, index) => {
    const x = gap + index * (barWidth + gap);
    const barHeight = Math.max((d.count / maxCount) * barAreaHeight, d.count > 0 ? 8 : 3);
    const y = barAreaBottom - barHeight;

    const rect = document.createElementNS(svgNs, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', barWidth);
    rect.setAttribute('height', barHeight);
    rect.setAttribute('rx', 6);
    rect.setAttribute('class', 'chart-bar' + (d.count > 0 ? ' has-count' : ''));
    weekChartSvg.appendChild(rect);

    const countText = document.createElementNS(svgNs, 'text');
    countText.setAttribute('x', x + barWidth / 2);
    countText.setAttribute('y', y - 6);
    countText.setAttribute('class', 'chart-bar-count' + (d.count > 0 ? ' has-count' : ''));
    countText.textContent = d.count;
    weekChartSvg.appendChild(countText);

    const dayIndex = new Date(`${toDateOnly(d.date)}T00:00:00`).getDay();
    const labelText = document.createElementNS(svgNs, 'text');
    labelText.setAttribute('x', x + barWidth / 2);
    labelText.setAttribute('y', barAreaBottom + 16);
    labelText.setAttribute('class', 'chart-bar-label');
    labelText.textContent = DAY_LABELS[dayIndex];
    weekChartSvg.appendChild(labelText);
  });
}

function renderCategorySummary() {
  categorySummaryEl.innerHTML = '';
  if (categories.length === 0) {
    const li = document.createElement('li');
    li.className = 'category-summary-empty';
    li.textContent = 'Todavía no creaste categorías.';
    categorySummaryEl.appendChild(li);
    return;
  }
  for (const cat of categories) {
    const count = tasks.filter((t) => t.category_id === cat.id).length;
    const li = document.createElement('li');
    li.className = 'category-summary-item';
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    dot.style.background = cat.color;
    const name = document.createElement('span');
    name.className = 'category-summary-name';
    name.textContent = cat.name;
    const countEl = document.createElement('span');
    countEl.className = 'category-summary-count';
    countEl.textContent = `${count} tarea${count === 1 ? '' : 's'}`;
    li.append(dot, name, countEl);
    categorySummaryEl.appendChild(li);
  }
}

// ============================================================
// Navegación inferior
// ============================================================
function switchView(view) {
  navButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  viewTasks.hidden = view !== 'tasks';
  viewStats.hidden = view !== 'stats';
  if (view === 'stats') loadStats();
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ============================================================
// Eventos de la interfaz
// ============================================================
document.getElementById('icon-priority').innerHTML = svgIcon('flag');
document.getElementById('icon-date').innerHTML = svgIcon('calendar');
document.getElementById('icon-add').innerHTML = svgIcon('plus');
document.getElementById('search-icon').innerHTML = svgIcon('search');
document.getElementById('nav-icon-tasks').innerHTML = svgIcon('list');
document.getElementById('nav-icon-stats').innerHTML = svgIcon('barChart');
categoryModalCloseBtn.innerHTML = svgIcon('x');
setTheme(getTheme()); // sincroniza el icono del botón con el tema actual

taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  try {
    await addTask(title, priorityInput.value, dueDateInput.value, categoryInput.value);
    input.value = '';
    priorityInput.value = 'media';
    dueDateInput.value = '';
    categoryInput.value = '';
    updateCategorySelectDot();
    input.focus();
  } catch (err) {
    showError(err);
  }
});

filtersBar.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  filtersBar.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('is-active', b === btn);
  });
  render();
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  render();
});

// Carga inicial al abrir la página.
renderColorSwatches();
loadAll();
