// server.js
// --------------------------------------------------------------------------
// Servidor Express: expone la API REST y sirve el frontend estático.
// --------------------------------------------------------------------------

// Las variables de entorno se cargan desde .env mediante la flag nativa de
// Node "--env-file-if-exists" (ver los scripts "start"/"dev" en package.json).
// En producción (Railway) las variables ya vienen inyectadas por la plataforma.

const path = require('path');
const express = require('express');
const db = require('./db');

const app = express();

// Middleware para poder leer cuerpos JSON en las peticiones (req.body).
app.use(express.json());

// Servimos el frontend (HTML/CSS/JS) desde la carpeta "public".
app.use(express.static(path.join(__dirname, 'public')));

// --------------------------------------------------------------------------
// Validación compartida entre rutas.
// --------------------------------------------------------------------------
const VALID_PRIORITIES = ['alta', 'media', 'baja'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// Acepta fechas en formato "AAAA-MM-DD" (el que produce <input type="date">).
function isValidDateString(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

// Lee y valida el "categoryId" opcional del cuerpo de la petición.
// Devuelve { ok: true, value } o { ok: false, error }.
function parseCategoryId(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { ok: true, value: null };
  }
  const categoryId = Number(rawValue);
  if (!Number.isInteger(categoryId)) {
    return { ok: false, error: 'La categoría no es válida.' };
  }
  return { ok: true, value: categoryId };
}

// Trae una tarea junto con el nombre/color de su categoría (si tiene).
async function fetchTaskWithCategory(id) {
  const { rows } = await db.query(
    `SELECT t.id, t.title, t.completed, t.priority, t.due_date, t.created_at, t.completed_at,
            t.category_id, c.name AS category_name, c.color AS category_color
     FROM tasks t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.id = $1`,
    [id]
  );
  return rows[0];
}

// --------------------------------------------------------------------------
// Rutas de tareas
// --------------------------------------------------------------------------

// GET /api/tasks -> Listar todas las tareas (las más recientes primero),
// incluyendo el nombre y color de su categoría.
app.get('/api/tasks', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT t.id, t.title, t.completed, t.priority, t.due_date, t.created_at, t.completed_at,
             t.category_id, c.name AS category_name, c.color AS category_color
      FROM tasks t
      LEFT JOIN categories c ON c.id = t.category_id
      ORDER BY t.created_at DESC, t.id DESC
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks -> Crear una tarea (prioridad, fecha límite y categoría opcionales)
app.post('/api/tasks', async (req, res, next) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'El título de la tarea es obligatorio.' });
    }

    let priority = 'media';
    if (req.body.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({ error: 'La prioridad debe ser "alta", "media" o "baja".' });
      }
      priority = req.body.priority;
    }

    let dueDate = null;
    if (req.body.dueDate) {
      if (!isValidDateString(req.body.dueDate)) {
        return res.status(400).json({ error: 'La fecha límite no es válida (usa el formato AAAA-MM-DD).' });
      }
      dueDate = req.body.dueDate;
    }

    const categoryResult = parseCategoryId(req.body.categoryId);
    if (!categoryResult.ok) {
      return res.status(400).json({ error: categoryResult.error });
    }

    const { rows } = await db.query(
      'INSERT INTO tasks (title, priority, due_date, category_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [title, priority, dueDate, categoryResult.value]
    );
    const task = await fetchTaskWithCategory(rows[0].id);
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id -> Editar título, prioridad, fecha límite, categoría
// y/o estado (completada/pendiente). Actualizaciones parciales.
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const fields = [];
    const values = [];
    let i = 1; // contador de placeholders $1, $2, ...

    if (typeof req.body.title === 'string') {
      const title = req.body.title.trim();
      if (!title) {
        return res.status(400).json({ error: 'El título no puede estar vacío.' });
      }
      fields.push(`title = $${i++}`);
      values.push(title);
    }

    if (req.body.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({ error: 'La prioridad debe ser "alta", "media" o "baja".' });
      }
      fields.push(`priority = $${i++}`);
      values.push(req.body.priority);
    }

    if (req.body.dueDate !== undefined) {
      let dueDate = null;
      if (req.body.dueDate) {
        if (!isValidDateString(req.body.dueDate)) {
          return res.status(400).json({ error: 'La fecha límite no es válida (usa el formato AAAA-MM-DD).' });
        }
        dueDate = req.body.dueDate;
      }
      fields.push(`due_date = $${i++}`);
      values.push(dueDate);
    }

    if (req.body.categoryId !== undefined) {
      const categoryResult = parseCategoryId(req.body.categoryId);
      if (!categoryResult.ok) {
        return res.status(400).json({ error: categoryResult.error });
      }
      fields.push(`category_id = $${i++}`);
      values.push(categoryResult.value);
    }

    // Si se cambia "completed", necesitamos saber el valor anterior para
    // no sumar la racha dos veces sobre una tarea que ya estaba completada.
    let justCompleted = false;
    if (typeof req.body.completed === 'boolean') {
      const current = await db.query('SELECT completed FROM tasks WHERE id = $1', [id]);
      if (current.rows.length === 0) {
        return res.status(404).json({ error: 'Tarea no encontrada.' });
      }
      justCompleted = req.body.completed === true && current.rows[0].completed === false;

      fields.push(`completed = $${i++}`);
      values.push(req.body.completed);
      // completed_at se marca al completar y se limpia al reabrir la tarea.
      fields.push(`completed_at = ${req.body.completed ? 'NOW()' : 'NULL'}`);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No hay campos válidos para actualizar.' });
    }

    values.push(id);
    const { rows } = await db.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${i} RETURNING id`,
      values
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Tarea no encontrada.' });
    }

    if (justCompleted) {
      await db.bumpStreak();
    }

    const task = await fetchTaskWithCategory(rows[0].id);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id -> Borrar una tarea
app.delete('/api/tasks/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const { rowCount } = await db.query('DELETE FROM tasks WHERE id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Tarea no encontrada.' });
    }
    res.status(204).end(); // 204 = sin contenido
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Rutas de categorías
// --------------------------------------------------------------------------

// GET /api/categories -> Listar categorías (orden alfabético)
app.get('/api/categories', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT id, name, color FROM categories ORDER BY name');
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/categories -> Crear una categoría nueva
app.post('/api/categories', async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'El nombre de la categoría es obligatorio.' });
    }

    const color = req.body.color;
    if (!HEX_COLOR_RE.test(color || '')) {
      return res.status(400).json({ error: 'El color debe ser hexadecimal, por ejemplo "#8b5cf6".' });
    }

    const { rows } = await db.query(
      'INSERT INTO categories (name, color) VALUES ($1, $2) RETURNING id, name, color',
      [name, color]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/categories/:id -> Borrar una categoría (las tareas que la
// usaban quedan sin categoría, no se borran).
app.delete('/api/categories/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const { rowCount } = await db.query('DELETE FROM categories WHERE id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Categoría no encontrada.' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// GET /api/streak -> Racha de días consecutivos completando al menos una tarea
// --------------------------------------------------------------------------
app.get('/api/streak', async (req, res, next) => {
  try {
    const streak = await db.getStreak();
    res.json({ streak });
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// GET /api/stats -> Tareas completadas por día en los últimos 7 días
// (incluye hoy y los días sin ninguna tarea completada, con conteo 0).
// --------------------------------------------------------------------------
app.get('/api/stats', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT gs::date AS date, COUNT(t.id)::int AS count
      FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') AS gs
      LEFT JOIN tasks t ON t.completed_at::date = gs::date
      GROUP BY gs
      ORDER BY gs
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Manejador de errores centralizado: cualquier error de las rutas cae aquí.
// --------------------------------------------------------------------------
app.use((err, req, res, next) => {
  console.error('[ERROR]', err);

  if (db.isConnectionError(err)) {
    return res.status(503).json({
      error: 'No se pudo conectar con la base de datos. Intenta de nuevo en unos segundos.',
    });
  }
  // Violación de llave foránea (p. ej. category_id que ya no existe).
  if (err.code === '23503') {
    return res.status(400).json({ error: 'La categoría seleccionada no existe.' });
  }
  // Violación de restricción única (p. ej. nombre de categoría repetido).
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Ya existe una categoría con ese nombre.' });
  }

  res.status(500).json({ error: 'Error interno del servidor.' });
});

// --------------------------------------------------------------------------
// Arranque del servidor
// Railway asigna el puerto por process.env.PORT; en local usamos 3000.
// --------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;

// Inicializamos la base de datos (espera la conexión y crea/migra el
// esquema) y luego levantamos el servidor. Si la BD no responde tras varios
// reintentos, no arrancamos y lo dejamos claro en el log.
db.initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor escuchando en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error(
      '\n[ERROR] No se pudo conectar con la base de datos tras varios intentos.\n' +
        'Verifica que DATABASE_URL sea correcta y que el servidor de PostgreSQL esté disponible.\n',
      err.message
    );
    process.exit(1);
  });
