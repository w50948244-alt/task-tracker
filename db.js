// db.js
// --------------------------------------------------------------------------
// Capa de acceso a la base de datos PostgreSQL.
// Usa un "pool" de conexiones (recomendado en producción en lugar de abrir
// y cerrar una conexión por cada petición).
// --------------------------------------------------------------------------

const { Pool, types } = require('pg');

// Por defecto "pg" convierte las columnas DATE en objetos Date de JS a
// medianoche UTC, lo que puede desfasar el día al mostrarlo según la zona
// horaria del servidor. Como solo nos interesa el texto "AAAA-MM-DD" (la
// fecha límite de una tarea, sin hora), devolvemos el valor tal cual llega.
types.setTypeParser(1082, (value) => value); // 1082 = OID del tipo DATE en PostgreSQL

// La cadena de conexión llega por la variable de entorno DATABASE_URL.
// Railway (y la mayoría de proveedores) la inyectan automáticamente.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  // Fallamos rápido y claro: sin base de datos la app no puede funcionar.
  console.error(
    '\n[ERROR] Falta la variable de entorno DATABASE_URL.\n' +
      'Copia .env.example a .env y coloca tu cadena de conexión de PostgreSQL.\n'
  );
  process.exit(1);
}

// Muchos proveedores gestionados (Railway, Heroku, Supabase, etc.) exigen SSL.
// En desarrollo local normalmente no hace falta. Detectamos el entorno:
// si la URL apunta a localhost/127.0.0.1 desactivamos SSL, si no, lo activamos
// aceptando el certificado del proveedor.
const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

// Sin este listener, un error en una conexión inactiva del pool (por ejemplo
// si la base de datos se reinicia) tumbaría todo el proceso de Node. Con él,
// simplemente lo registramos y el pool sigue funcionando.
pool.on('error', (err) => {
  console.error('[DB] Error inesperado en una conexión del pool:', err.message);
});

// Códigos/mensajes típicos cuando PostgreSQL no responde (apagado, host
// incorrecto, timeout de red, etc.). Se usan para distinguir "la base de
// datos no responde" de otros errores del programa.
const CONNECTION_ERROR_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET']);

function isConnectionError(err) {
  return CONNECTION_ERROR_CODES.has(err.code) || /connection.*(terminated|timeout)/i.test(err.message || '');
}

// Espera a que la base de datos esté lista, reintentando unas cuantas veces.
// Es útil en despliegues donde el contenedor de la app puede arrancar antes
// que el de PostgreSQL.
async function waitForDatabase(retries = 5, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      if (attempt === retries) throw err;
      console.warn(
        `[DB] No responde todavía (intento ${attempt}/${retries}). Reintentando en ${delayMs / 1000}s...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

// initDb: espera la conexión y deja el esquema al día. Se ejecuta una sola
// vez al arrancar el servidor, y es seguro correrla cada vez (todas las
// sentencias son idempotentes: "IF NOT EXISTS" / "ON CONFLICT DO NOTHING").
// Así, cualquier despliegue nuevo migra la base de datos automáticamente sin
// pasos manuales.
async function initDb() {
  await waitForDatabase();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id          SERIAL PRIMARY KEY,
      title       TEXT        NOT NULL,
      completed   BOOLEAN     NOT NULL DEFAULT FALSE,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Columnas añadidas para prioridad, fecha límite y fecha de finalización.
  // "ADD COLUMN IF NOT EXISTS" no hace nada si ya existen (por ejemplo, en
  // una base de datos que ya tenía la tabla "tasks" de antes).
  await pool.query(`
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority     TEXT NOT NULL DEFAULT 'media';
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date     DATE;
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
  `);

  // Tabla de un solo registro (id = 1) que guarda la racha de días
  // consecutivos completando al menos una tarea.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (
      id                  INTEGER PRIMARY KEY DEFAULT 1,
      current_streak      INTEGER NOT NULL DEFAULT 0,
      last_completed_date DATE
    );
  `);
  await pool.query(`INSERT INTO app_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;`);

  // Categorías para agrupar tareas (p. ej. "Trabajo", "Estudio", "Personal"),
  // cada una con un color propio.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id         SERIAL PRIMARY KEY,
      name       TEXT UNIQUE NOT NULL,
      color      TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Sembramos tres categorías de ejemplo solo la primerísima vez (cuando la
  // tabla está completamente vacía), para que la app no arranque sin nada
  // que mostrar. Si el usuario las borra después, no se vuelven a crear.
  await pool.query(`
    INSERT INTO categories (name, color)
    SELECT * FROM (VALUES
      ('Trabajo',  '#3b82f6'),
      ('Estudio',  '#8b5cf6'),
      ('Personal', '#10b981')
    ) AS seed(name, color)
    WHERE NOT EXISTS (SELECT 1 FROM categories);
  `);

  // Cada tarea puede pertenecer opcionalmente a una categoría. Si se borra
  // la categoría, la tarea no se borra: simplemente queda sin categoría.
  await pool.query(`
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category_id
      INTEGER REFERENCES categories(id) ON DELETE SET NULL;
  `);
}

// Se llama cuando una tarea pasa de pendiente a completada. Actualiza la
// racha de días consecutivos:
// - si ya se completó algo hoy, la racha no cambia (no cuenta dos veces);
// - si lo último completado fue ayer, la racha sube en 1;
// - en cualquier otro caso (primera vez, o hubo un día sin completar nada),
//   la racha se reinicia en 1.
async function bumpStreak() {
  const { rows } = await pool.query(`
    UPDATE app_state
    SET current_streak = CASE
          WHEN last_completed_date = CURRENT_DATE THEN current_streak
          WHEN last_completed_date = CURRENT_DATE - INTERVAL '1 day' THEN current_streak + 1
          ELSE 1
        END,
        last_completed_date = CURRENT_DATE
    WHERE id = 1
    RETURNING current_streak;
  `);
  return rows[0].current_streak;
}

// Lee la racha actual (0 si nunca se completó nada).
async function getStreak() {
  const { rows } = await pool.query('SELECT current_streak FROM app_state WHERE id = 1');
  return rows[0] ? rows[0].current_streak : 0;
}

module.exports = {
  // Exponemos "query" para lanzar consultas desde las rutas
  query: (text, params) => pool.query(text, params),
  initDb,
  isConnectionError,
  bumpStreak,
  getStreak,
};
