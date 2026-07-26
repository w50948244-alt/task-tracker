// db.js
// --------------------------------------------------------------------------
// Capa de acceso a la base de datos PostgreSQL para RomanoFit (app de
// fitness). Usa un "pool" de conexiones (recomendado en producción en lugar
// de abrir y cerrar una conexión por cada petición).
// --------------------------------------------------------------------------

const { Pool, types } = require('pg');

// Por defecto "pg" devuelve las columnas DATE y NUMERIC como texto/objetos
// poco convenientes para JS. Los normalizamos una sola vez, a nivel global:
//  - DATE (OID 1082): lo dejamos como texto "AAAA-MM-DD" tal cual llega, en
//    vez de convertirlo a un objeto Date a medianoche UTC (evita desfases
//    de día según la zona horaria del servidor).
//  - NUMERIC (OID 1700): lo convertimos a número de JS. Por defecto "pg" lo
//    deja como string para no perder precisión, pero aquí trabajamos con
//    pesos/alturas donde un número es mucho más cómodo y seguro de operar
//    en el frontend (evita bugs como "70.5" + 1 concatenando en vez de sumar).
types.setTypeParser(1082, (value) => value);
types.setTypeParser(1700, (value) => (value === null ? null : parseFloat(value)));

// La cadena de conexión llega por la variable de entorno DATABASE_URL.
// Railway (y la mayoría de proveedores) la inyectan automáticamente.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    '\n[ERROR] Falta la variable de entorno DATABASE_URL.\n' +
      'Copia .env.example a .env y coloca tu cadena de conexión de PostgreSQL.\n'
  );
  process.exit(1);
}

// Muchos proveedores gestionados (Railway, Heroku, Supabase, etc.) exigen SSL.
// En desarrollo local normalmente no hace falta.
const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
  console.error('[DB] Error inesperado en una conexión del pool:', err.message);
});

const CONNECTION_ERROR_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET']);

function isConnectionError(err) {
  return CONNECTION_ERROR_CODES.has(err.code) || /connection.*(terminated|timeout)/i.test(err.message || '');
}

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

// --------------------------------------------------------------------------
// Librería de ejercicios: se siembra una sola vez (cuando la tabla está
// vacía). 33 ejercicios comunes de gimnasio, organizados por grupo
// muscular, cada uno con una guía corta de ejecución.
//
// tier: 'compound' | 'isolation' | 'bodyweight' — se usa para estimar el
//   peso sugerido de una rutina (ver server.js).
// unit: 'reps' | 'seconds' — algunos ejercicios (plancha, cardio) se miden
//   por tiempo en vez de repeticiones.
// --------------------------------------------------------------------------
const EXERCISES_SEED = [
  // ---- Pecho ----
  {
    name: 'Press de banca con barra',
    group: 'Pecho',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Acuéstate en el banco con los pies firmes en el piso y el core apretado.',
      'Agarra la barra un poco más ancho que el ancho de los hombros.',
      'Baja la barra de forma controlada hasta rozar el pecho.',
      'Empuja hacia arriba extendiendo los brazos sin bloquear los codos.',
    ],
  },
  {
    name: 'Press inclinado con mancuernas',
    group: 'Pecho',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Ajusta el banco a 30-45 grados de inclinación.',
      'Sostén una mancuerna en cada mano a la altura del pecho.',
      'Empuja las mancuernas hacia arriba hasta casi juntarlas.',
      'Baja controladamente hasta sentir estiramiento en el pecho.',
    ],
  },
  {
    name: 'Aperturas con mancuernas',
    group: 'Pecho',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Acuéstate en un banco plano con una mancuerna en cada mano.',
      'Extiende los brazos hacia arriba con un ligero doblez en el codo.',
      'Abre los brazos hacia los lados en forma de arco controlado.',
      'Junta las mancuernas de nuevo arriba apretando el pecho.',
    ],
  },
  {
    name: 'Fondos en paralelas (dips)',
    group: 'Pecho',
    tier: 'bodyweight',
    unit: 'reps',
    steps: [
      'Sujétate de las barras paralelas con los brazos extendidos.',
      'Inclina el torso ligeramente hacia adelante.',
      'Baja el cuerpo doblando los codos hasta sentir estiramiento en el pecho.',
      'Empuja hacia arriba hasta extender los brazos por completo.',
    ],
  },
  {
    name: 'Press de banca con mancuernas',
    group: 'Pecho',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Acuéstate en el banco con una mancuerna en cada mano a la altura del pecho.',
      'Mantén los pies firmes en el piso y el core activado.',
      'Empuja las mancuernas hacia arriba hasta extender los brazos.',
      'Baja controladamente hasta sentir estiramiento en el pecho.',
    ],
  },

  // ---- Espalda ----
  {
    name: 'Dominadas',
    group: 'Espalda',
    tier: 'bodyweight',
    unit: 'reps',
    steps: [
      'Sujeta la barra con las palmas hacia adelante, un poco más ancho que los hombros.',
      'Cuelga con los brazos extendidos y el core apretado.',
      'Tira de tu cuerpo hacia arriba hasta que el mentón pase la barra.',
      'Baja controladamente hasta extender los brazos por completo.',
    ],
  },
  {
    name: 'Remo con barra',
    group: 'Espalda',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Sujeta la barra con agarre pronado, un poco más ancho que los hombros.',
      'Inclina el torso hacia adelante manteniendo la espalda recta.',
      'Tira de la barra hacia el abdomen apretando los omóplatos.',
      'Baja controladamente hasta extender los brazos.',
    ],
  },
  {
    name: 'Jalón al pecho',
    group: 'Espalda',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Siéntate en la máquina y sujeta la barra con agarre ancho.',
      'Mantén el pecho arriba y el core activado.',
      'Tira de la barra hacia la parte alta del pecho.',
      'Sube controladamente hasta extender los brazos.',
    ],
  },
  {
    name: 'Remo con mancuerna a un brazo',
    group: 'Espalda',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Apoya una rodilla y una mano en un banco, con la espalda recta.',
      'Sostén la mancuerna con el brazo libre extendido hacia abajo.',
      'Tira de la mancuerna hacia la cadera apretando la espalda.',
      'Baja controladamente hasta extender el brazo.',
    ],
  },
  {
    name: 'Peso muerto',
    group: 'Espalda',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Colócate frente a la barra con los pies al ancho de cadera.',
      'Flexiona caderas y rodillas para sujetar la barra con la espalda recta.',
      'Levántate extendiendo caderas y rodillas al mismo tiempo.',
      'Baja la barra controladamente siguiendo el mismo camino.',
    ],
  },

  // ---- Pierna ----
  {
    name: 'Sentadilla con barra',
    group: 'Pierna',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Coloca la barra sobre la parte alta de la espalda, pies al ancho de hombros.',
      'Baja flexionando cadera y rodillas, manteniendo la espalda recta.',
      'Baja hasta que los muslos queden paralelos al piso.',
      'Empuja con los talones para volver a la posición inicial.',
    ],
  },
  {
    name: 'Prensa de piernas',
    group: 'Pierna',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Siéntate en la máquina con los pies al ancho de hombros sobre la plataforma.',
      'Suelta el seguro y baja controladamente flexionando las rodillas.',
      'Baja hasta formar un ángulo de 90 grados en las rodillas.',
      'Empuja la plataforma hasta extender las piernas sin bloquear las rodillas.',
    ],
  },
  {
    name: 'Zancadas',
    group: 'Pierna',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Da un paso largo hacia adelante manteniendo el torso erguido.',
      'Baja el cuerpo hasta que ambas rodillas formen un ángulo de 90 grados.',
      'Empuja con la pierna delantera para volver a la posición inicial.',
      'Alterna de pierna en cada repetición.',
    ],
  },
  {
    name: 'Curl femoral',
    group: 'Pierna',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Acuéstate boca abajo en la máquina con los tobillos bajo el rodillo.',
      'Sujeta las agarraderas y mantén la cadera pegada al banco.',
      'Flexiona las rodillas llevando el rodillo hacia los glúteos.',
      'Baja controladamente hasta extender las piernas.',
    ],
  },
  {
    name: 'Extensión de cuádriceps',
    group: 'Pierna',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Siéntate en la máquina con los tobillos detrás del rodillo.',
      'Sujeta las agarraderas laterales para estabilizarte.',
      'Extiende las piernas hasta casi bloquear las rodillas.',
      'Baja controladamente sin soltar la tensión.',
    ],
  },
  {
    name: 'Elevación de talones',
    group: 'Pierna',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Colócate de pie con la punta de los pies sobre un escalón o plataforma.',
      'Sujeta un apoyo o mancuernas para mantener el equilibrio.',
      'Sube los talones lo más alto posible, contrayendo las pantorrillas.',
      'Baja controladamente hasta sentir estiramiento.',
    ],
  },

  // ---- Hombro ----
  {
    name: 'Press militar con barra',
    group: 'Hombro',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Sujeta la barra a la altura de los hombros con agarre firme.',
      'Mantén el core apretado y los pies al ancho de hombros.',
      'Empuja la barra hacia arriba hasta extender los brazos.',
      'Baja controladamente hasta la posición inicial.',
    ],
  },
  {
    name: 'Elevaciones laterales con mancuernas',
    group: 'Hombro',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Sostén una mancuerna en cada mano a los lados del cuerpo.',
      'Mantén una ligera flexión en los codos.',
      'Eleva los brazos hacia los lados hasta la altura de los hombros.',
      'Baja controladamente hasta la posición inicial.',
    ],
  },
  {
    name: 'Elevaciones frontales',
    group: 'Hombro',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Sostén una mancuerna en cada mano frente a los muslos.',
      'Mantén el torso estable y el core activado.',
      'Eleva los brazos hacia adelante hasta la altura de los hombros.',
      'Baja controladamente hasta la posición inicial.',
    ],
  },
  {
    name: 'Press Arnold',
    group: 'Hombro',
    tier: 'compound',
    unit: 'reps',
    steps: [
      'Sostén las mancuernas frente a los hombros con las palmas hacia ti.',
      'Empuja hacia arriba mientras rotas las palmas hacia adelante.',
      'Extiende completamente los brazos arriba.',
      'Baja controladamente rotando de vuelta a la posición inicial.',
    ],
  },

  // ---- Brazo ----
  {
    name: 'Curl de bíceps con barra',
    group: 'Brazo',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Sujeta la barra con agarre supino al ancho de hombros.',
      'Mantén los codos pegados al torso.',
      'Flexiona los brazos llevando la barra hacia los hombros.',
      'Baja controladamente hasta extender los brazos.',
    ],
  },
  {
    name: 'Curl martillo con mancuernas',
    group: 'Brazo',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Sostén una mancuerna en cada mano con agarre neutro (palmas enfrentadas).',
      'Mantén los codos pegados al torso.',
      'Flexiona los brazos llevando las mancuernas hacia los hombros.',
      'Baja controladamente hasta extender los brazos.',
    ],
  },
  {
    name: 'Press francés',
    group: 'Brazo',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Acuéstate en un banco sosteniendo una barra o mancuernas sobre el pecho.',
      'Mantén los codos apuntando hacia el techo.',
      'Flexiona los codos bajando el peso hacia la frente.',
      'Extiende los brazos de vuelta a la posición inicial.',
    ],
  },
  {
    name: 'Extensión de tríceps en polea',
    group: 'Brazo',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Sujeta la cuerda o barra de la polea alta con ambas manos.',
      'Mantén los codos pegados al torso.',
      'Extiende los brazos hacia abajo hasta bloquear los codos.',
      'Sube controladamente hasta la posición inicial.',
    ],
  },
  {
    name: 'Curl concentrado',
    group: 'Brazo',
    tier: 'isolation',
    unit: 'reps',
    steps: [
      'Siéntate en un banco con el codo apoyado en el muslo.',
      'Sostén una mancuerna con el brazo extendido hacia abajo.',
      'Flexiona el brazo llevando la mancuerna hacia el hombro.',
      'Baja controladamente hasta extender el brazo.',
    ],
  },

  // ---- Core ----
  {
    name: 'Plancha',
    group: 'Core',
    tier: 'bodyweight',
    unit: 'seconds',
    steps: [
      'Apóyate en los antebrazos y las puntas de los pies.',
      'Mantén el cuerpo en línea recta desde la cabeza hasta los talones.',
      'Aprieta el core y los glúteos durante todo el ejercicio.',
      'Mantén la posición sin dejar caer la cadera.',
    ],
  },
  {
    name: 'Crunch abdominal',
    group: 'Core',
    tier: 'bodyweight',
    unit: 'reps',
    steps: [
      'Acuéstate boca arriba con las rodillas flexionadas y los pies apoyados.',
      'Coloca las manos detrás de la cabeza sin tirar del cuello.',
      'Eleva los hombros del piso contrayendo el abdomen.',
      'Baja controladamente sin apoyar completamente la cabeza.',
    ],
  },
  {
    name: 'Elevación de piernas colgado',
    group: 'Core',
    tier: 'bodyweight',
    unit: 'reps',
    steps: [
      'Cuelga de una barra con los brazos extendidos.',
      'Mantén el core apretado y evita balancearte.',
      'Eleva las piernas hacia el pecho manteniéndolas lo más rectas posible.',
      'Baja controladamente hasta la posición inicial.',
    ],
  },
  {
    name: 'Russian twist',
    group: 'Core',
    tier: 'bodyweight',
    unit: 'reps',
    steps: [
      'Siéntate con las rodillas flexionadas y el torso ligeramente inclinado hacia atrás.',
      'Sostén un peso o las manos juntas frente al pecho.',
      'Gira el torso llevando el peso de un lado al otro.',
      'Mantén el core apretado durante todo el movimiento.',
    ],
  },

  // ---- Cardio ----
  {
    name: 'Cinta de correr',
    group: 'Cardio',
    tier: 'bodyweight',
    unit: 'seconds',
    steps: [
      'Comienza con un ritmo suave para calentar durante unos minutos.',
      'Aumenta gradualmente la velocidad o inclinación.',
      'Mantén una postura erguida y una respiración constante.',
      'Reduce la velocidad progresivamente al finalizar para enfriar.',
    ],
  },
  {
    name: 'Bicicleta estática',
    group: 'Cardio',
    tier: 'bodyweight',
    unit: 'seconds',
    steps: [
      'Ajusta el asiento a la altura de tu cadera.',
      'Comienza pedaleando a un ritmo cómodo para calentar.',
      'Aumenta la resistencia o velocidad según tu objetivo.',
      'Mantén una cadencia constante durante todo el intervalo.',
    ],
  },
  {
    name: 'Remo (máquina)',
    group: 'Cardio',
    tier: 'bodyweight',
    unit: 'seconds',
    steps: [
      'Siéntate con los pies asegurados en las plataformas.',
      'Empuja con las piernas antes de tirar con los brazos.',
      'Lleva la manija hacia el abdomen manteniendo la espalda recta.',
      'Regresa controladamente extendiendo brazos y luego piernas.',
    ],
  },
  {
    name: 'Saltar la cuerda',
    group: 'Cardio',
    tier: 'bodyweight',
    unit: 'seconds',
    steps: [
      'Sostén los extremos de la cuerda con los codos pegados al cuerpo.',
      'Salta con un movimiento suave, usando principalmente las muñecas.',
      'Mantén un ritmo constante y la mirada al frente.',
      'Aterriza suavemente sobre la punta de los pies.',
    ],
  },
];

async function seedExercises() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM exercises');
  if (rows[0].count > 0) return; // ya se sembró antes; no lo repetimos

  for (const ex of EXERCISES_SEED) {
    await pool.query(
      `INSERT INTO exercises (name, muscle_group, instructions, intensity_tier, unit)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (name) DO NOTHING`,
      [ex.name, ex.group, ex.steps, ex.tier, ex.unit]
    );
  }
}

// --------------------------------------------------------------------------
// initDb: deja el esquema al día. Es seguro correrla en cada arranque
// (CREATE TABLE / ADD COLUMN usan "IF NOT EXISTS"), así que cualquier
// despliegue nuevo migra la base de datos automáticamente sin pasos
// manuales.
//
// Esta versión agrega cuentas de usuario: cada rutina, entrenamiento, peso
// y récord ahora pertenece a un usuario. Como las tablas anteriores no
// tenían ningún concepto de "dueño", no hay forma de asignarles un usuario
// real, así que se recrean vacías (igual que se hizo antes al pasar de
// "lista de tareas" a esta app de fitness). La librería de ejercicios
// (`exercises`) es compartida por todos los usuarios y NO se toca.
// --------------------------------------------------------------------------
async function initDb() {
  await waitForDatabase();

  await pool.query(`
    DROP TABLE IF EXISTS personal_records CASCADE;
    DROP TABLE IF EXISTS workout_exercises CASCADE;
    DROP TABLE IF EXISTS workouts CASCADE;
    DROP TABLE IF EXISTS routine_exercises CASCADE;
    DROP TABLE IF EXISTS routines CASCADE;
    DROP TABLE IF EXISTS weight_logs CASCADE;
    DROP TABLE IF EXISTS user_profile CASCADE;
    DROP TABLE IF EXISTS app_streak CASCADE;
  `);

  // ---- Cuentas de usuario ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id                  SERIAL PRIMARY KEY,
      email               TEXT UNIQUE NOT NULL,
      password_hash       TEXT,
      google_id           TEXT UNIQUE,
      has_seen_onboarding BOOLEAN NOT NULL DEFAULT FALSE,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // ---- Perfil de usuario (una fila por usuario) ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_profile (
      user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT,
      age        INTEGER,
      weight_kg  NUMERIC(5,2),
      height_cm  NUMERIC(5,1),
      goal       TEXT CHECK (goal IN ('ganar_musculo', 'perder_grasa', 'mantenimiento')),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // ---- Librería de ejercicios (compartida por todos los usuarios) ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS exercises (
      id             SERIAL PRIMARY KEY,
      name           TEXT NOT NULL UNIQUE,
      muscle_group   TEXT NOT NULL,
      instructions   TEXT[] NOT NULL,
      intensity_tier TEXT NOT NULL DEFAULT 'compound' CHECK (intensity_tier IN ('compound', 'isolation', 'bodyweight')),
      unit           TEXT NOT NULL DEFAULT 'reps' CHECK (unit IN ('reps', 'seconds'))
    );
  `);
  await seedExercises();

  // ---- Rutinas guardadas ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS routines (
      id            SERIAL PRIMARY KEY,
      user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name          TEXT NOT NULL,
      muscle_groups TEXT[] NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS routine_exercises (
      id               SERIAL PRIMARY KEY,
      routine_id       INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
      exercise_id      INTEGER NOT NULL REFERENCES exercises(id),
      position         INTEGER NOT NULL,
      suggested_sets   INTEGER NOT NULL,
      suggested_reps   INTEGER NOT NULL,
      suggested_weight NUMERIC(6,2) NOT NULL DEFAULT 0
    );
  `);

  // ---- Entrenamientos registrados (historial) ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS workouts (
      id               SERIAL PRIMARY KEY,
      user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      routine_id       INTEGER REFERENCES routines(id) ON DELETE SET NULL,
      routine_name     TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS workout_exercises (
      id            SERIAL PRIMARY KEY,
      workout_id    INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id   INTEGER REFERENCES exercises(id),
      exercise_name TEXT NOT NULL,
      sets          INTEGER NOT NULL,
      reps          INTEGER NOT NULL,
      weight_kg     NUMERIC(6,2) NOT NULL DEFAULT 0
    );
  `);

  // ---- Peso corporal a través del tiempo ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS weight_logs (
      id        SERIAL PRIMARY KEY,
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      weight_kg NUMERIC(5,2) NOT NULL,
      logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // ---- Récords personales: un máximo por ejercicio y usuario ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS personal_records (
      id            SERIAL PRIMARY KEY,
      user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      exercise_id   INTEGER NOT NULL REFERENCES exercises(id),
      exercise_name TEXT NOT NULL,
      weight_kg     NUMERIC(6,2) NOT NULL,
      reps          INTEGER NOT NULL,
      workout_id    INTEGER REFERENCES workouts(id) ON DELETE SET NULL,
      achieved_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, exercise_id)
    );
  `);

  // ---- Racha de días consecutivos entrenando (una fila por usuario) ----
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_streak (
      user_id           INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      current_streak    INTEGER NOT NULL DEFAULT 0,
      last_workout_date DATE
    );
  `);
}

// Se llama al guardar un entrenamiento. Misma lógica que cualquier racha de
// hábito diario: si ya se entrenó hoy no duplica el conteo; si lo último
// fue ayer, suma 1; si hubo un hueco de más de un día, reinicia en 1.
// Usa upsert porque puede ser la primera vez que este usuario entrena.
async function bumpStreak(userId) {
  const { rows } = await pool.query(
    `
    INSERT INTO app_streak (user_id, current_streak, last_workout_date)
    VALUES ($1, 1, CURRENT_DATE)
    ON CONFLICT (user_id) DO UPDATE
    SET current_streak = CASE
          WHEN app_streak.last_workout_date = CURRENT_DATE THEN app_streak.current_streak
          WHEN app_streak.last_workout_date = CURRENT_DATE - INTERVAL '1 day' THEN app_streak.current_streak + 1
          ELSE 1
        END,
        last_workout_date = CURRENT_DATE
    RETURNING current_streak;
  `,
    [userId]
  );
  return rows[0].current_streak;
}

async function getStreak(userId) {
  const { rows } = await pool.query('SELECT current_streak FROM app_streak WHERE user_id = $1', [userId]);
  return rows[0] ? rows[0].current_streak : 0;
}

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool, // lo usa connect-pg-simple para guardar las sesiones en PostgreSQL
  initDb,
  isConnectionError,
  bumpStreak,
  getStreak,
};
