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
// Validación de los campos nuevos (prioridad y fecha límite), compartida
// entre las rutas POST y PATCH.
// --------------------------------------------------------------------------
const VALID_PRIORITIES = ['alta', 'media', 'baja'];
const COLUMNS = 'id, title, completed, priority, due_date, created_at, completed_at';

// Acepta fechas en formato "AAAA-MM-DD" (el que produce <input type="date">).
function isValidDateString(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

// --------------------------------------------------------------------------
// Rutas de la API REST
// Todas devuelven JSON y viven bajo el prefijo /api/tasks
// --------------------------------------------------------------------------

// GET /api/tasks -> Listar todas las tareas (las más recientes primero)
app.get('/api/tasks', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT ${COLUMNS} FROM tasks ORDER BY created_at DESC, id DESC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/streak -> Racha de días consecutivos completando al menos una tarea
app.get('/api/streak', async (req, res, next) => {
  try {
    const streak = await db.getStreak();
    res.json({ streak });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks -> Crear una tarea nueva (con prioridad y fecha límite opcionales)
app.post('/api/tasks', async (req, res, next) => {
  try {
    // Validamos y limpiamos el título recibido.
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'El título de la tarea es obligatorio.' });
    }

    // Prioridad: si no se especifica, usamos "media" por defecto.
    let priority = 'media';
    if (req.body.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({ error: 'La prioridad debe ser "alta", "media" o "baja".' });
      }
      priority = req.body.priority;
    }

    // Fecha límite: opcional. Vacía/ausente = sin fecha (NULL).
    let dueDate = null;
    if (req.body.dueDate) {
      if (!isValidDateString(req.body.dueDate)) {
        return res.status(400).json({ error: 'La fecha límite no es válida (usa el formato AAAA-MM-DD).' });
      }
      dueDate = req.body.dueDate;
    }

    const { rows } = await db.query(
      `INSERT INTO tasks (title, priority, due_date) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
      [title, priority, dueDate]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id -> Editar título, prioridad, fecha límite y/o estado
// (completada/pendiente). Aceptamos actualizaciones parciales: se puede
// enviar cualquier subconjunto de estos campos.
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    // Construimos dinámicamente la consulta según los campos recibidos.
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

    values.push(id); // el último placeholder es el id del WHERE
    const { rows } = await db.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${i} RETURNING ${COLUMNS}`,
      values
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Tarea no encontrada.' });
    }

    if (justCompleted) {
      await db.bumpStreak();
    }

    res.json(rows[0]);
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
// Manejador de errores centralizado: cualquier error de las rutas cae aquí.
// Si la base de datos no responde, devolvemos 503 con un mensaje claro en
// vez del genérico 500, para que el frontend pueda mostrarlo tal cual.
// --------------------------------------------------------------------------
app.use((err, req, res, next) => {
  console.error('[ERROR]', err);

  if (db.isConnectionError(err)) {
    return res.status(503).json({
      error: 'No se pudo conectar con la base de datos. Intenta de nuevo en unos segundos.',
    });
  }

  res.status(500).json({ error: 'Error interno del servidor.' });
});

// --------------------------------------------------------------------------
// Arranque del servidor
// Railway asigna el puerto por process.env.PORT; en local usamos 3000.
// --------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;

// Inicializamos la base de datos (espera la conexión y crea la tabla si no
// existe) y luego levantamos el servidor. Si la BD no responde tras varios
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
