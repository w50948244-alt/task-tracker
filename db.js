// db.js
// --------------------------------------------------------------------------
// Capa de acceso a la base de datos PostgreSQL.
// Usa un "pool" de conexiones (recomendado en producción en lugar de abrir
// y cerrar una conexión por cada petición).
// --------------------------------------------------------------------------

const { Pool } = require('pg');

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

// initDb: espera la conexión y crea la tabla "tasks" si todavía no existe.
// Se ejecuta una sola vez al arrancar el servidor.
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
}

module.exports = {
  // Exponemos "query" para lanzar consultas desde las rutas
  query: (text, params) => pool.query(text, params),
  initDb,
  isConnectionError,
};
