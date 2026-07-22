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
// Rutas de la API REST
// Todas devuelven JSON y viven bajo el prefijo /api/tasks
// --------------------------------------------------------------------------

// GET /api/tasks -> Listar todas las tareas (las más recientes primero)
app.get('/api/tasks', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, title, completed, created_at FROM tasks ORDER BY created_at DESC, id DESC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks -> Crear una tarea nueva
app.post('/api/tasks', async (req, res, next) => {
  try {
    // Validamos y limpiamos el título recibido.
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'El título de la tarea es obligatorio.' });
    }

    const { rows } = await db.query(
      'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, completed, created_at',
      [title]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:id -> Editar el título y/o el estado (completada/pendiente)
// Aceptamos actualizaciones parciales: se puede enviar solo "title", solo
// "completed", o ambos.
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

    if (typeof req.body.completed === 'boolean') {
      fields.push(`completed = $${i++}`);
      values.push(req.body.completed);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No hay campos válidos para actualizar.' });
    }

    values.push(id); // el último placeholder es el id del WHERE
    const { rows } = await db.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${i} RETURNING id, title, completed, created_at`,
      values
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Tarea no encontrada.' });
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
