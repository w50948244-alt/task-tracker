// server.js
// --------------------------------------------------------------------------
// Servidor Express de RomanoFit (app de fitness): expone la API REST y
// sirve el frontend estático. Incluye cuentas de usuario (correo/contraseña
// y Google Sign-In) con sesiones guardadas en PostgreSQL.
// --------------------------------------------------------------------------

// Las variables de entorno se cargan desde .env mediante la flag nativa de
// Node "--env-file-if-exists" (ver los scripts "start"/"dev" en package.json).
// En producción (Railway) las variables ya vienen inyectadas por la plataforma.

const path = require('path');
const express = require('express');
const bcrypt = require('bcrypt');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const db = require('./db');

const app = express();

// Railway (y la mayoría de plataformas) ponen la app detrás de un proxy que
// termina el TLS. Sin esto, Express cree que la conexión no es segura y no
// respeta la cookie de sesión "secure" en producción.
app.set('trust proxy', 1);

app.use(express.json());

// --------------------------------------------------------------------------
// Sesiones (guardadas en PostgreSQL, sobreviven a un reinicio del servidor)
// --------------------------------------------------------------------------
if (!process.env.SESSION_SECRET) {
  console.warn(
    '\n[AVISO] Falta la variable de entorno SESSION_SECRET: se usará un valor por defecto.\n' +
      'Definila en producción (Railway → Variables) para que las sesiones sean seguras\n' +
      'y no se invaliden si el proceso cambia de valor por defecto entre despliegues.\n'
  );
}

app.use(
  session({
    store: new pgSession({
      pool: db.pool,
      tableName: 'session',
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || 'romanofit-dev-secret-cambiame',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 días
      httpOnly: true,
      secure: 'auto', // usa HTTPS cuando la conexión (o el proxy) es segura
      sameSite: 'lax',
    },
  })
);

app.use(express.static(path.join(__dirname, 'public')));

// --------------------------------------------------------------------------
// Constantes y helpers compartidos
// --------------------------------------------------------------------------
const MUSCLE_GROUPS = ['Pecho', 'Espalda', 'Pierna', 'Hombro', 'Brazo', 'Core', 'Cardio'];
const VALID_GOALS = ['ganar_musculo', 'perder_grasa', 'mantenimiento'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Debes iniciar sesión.' });
  }
  next();
}

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Reparte la selección de ejercicios entre los grupos musculares elegidos,
// rotando entre grupos para que la rutina quede balanceada.
function pickExercisesForGroups(allExercises, muscleGroups, totalCount) {
  const byGroup = muscleGroups.map((g) => shuffle(allExercises.filter((e) => e.muscle_group === g)));
  const picked = [];
  let i = 0;
  while (picked.length < totalCount && byGroup.some((arr) => arr.length > 0)) {
    const group = byGroup[i % byGroup.length];
    if (group.length > 0) picked.push(group.shift());
    i++;
  }
  return picked;
}

// Sets/reps sugeridos según el objetivo del usuario. Los ejercicios que se
// miden por tiempo (plancha, cardio) usan "reps" como segundos por serie.
function suggestSetsReps(goal, unit) {
  if (unit === 'seconds') {
    return goal === 'perder_grasa' ? { sets: 4, reps: 45 } : { sets: 3, reps: 30 };
  }
  if (goal === 'ganar_musculo') return { sets: 4, reps: 9 };
  if (goal === 'perder_grasa') return { sets: 3, reps: 15 };
  return { sets: 3, reps: 12 }; // mantenimiento
}

function roundToStep(value, step) {
  return Math.round(value / step) * step;
}

// Estima un peso inicial razonable para un ejercicio:
// - Si el usuario ya tiene un récord en ese ejercicio, parte de ahí (con un
//   porcentaje según el objetivo: menos peso para "perder grasa", que
//   prioriza más repeticiones).
// - Si no, estima según su peso corporal y el tipo de ejercicio (los
//   compuestos con barra mueven más peso relativo que los de aislamiento).
// Es una sugerencia de punto de partida, no una prescripción exacta.
function suggestWeight(tier, profile, priorRecordWeight) {
  if (tier === 'bodyweight') return 0;

  let base;
  if (priorRecordWeight) {
    const factor = profile.goal === 'perder_grasa' ? 0.65 : profile.goal === 'mantenimiento' ? 0.75 : 0.85;
    base = priorRecordWeight * factor;
  } else {
    const tierFactor = tier === 'compound' ? 0.55 : 0.12;
    const goalFactor = profile.goal === 'perder_grasa' ? 0.8 : profile.goal === 'mantenimiento' ? 0.9 : 1.0;
    const ageFactor = profile.age >= 50 ? 0.85 : profile.age >= 40 ? 0.92 : 1.0;
    base = profile.weight_kg * tierFactor * goalFactor * ageFactor;
  }
  return Math.max(2.5, roundToStep(base, 2.5));
}

// Perfil con valores por defecto razonables, para poder generar rutinas
// incluso antes de que el usuario complete su perfil.
async function getProfileWithDefaults(userId) {
  const { rows } = await db.query('SELECT * FROM user_profile WHERE user_id = $1', [userId]);
  const profile = rows[0] || {};
  return {
    name: profile.name || '',
    age: profile.age || 30,
    weight_kg: profile.weight_kg || 70,
    height_cm: profile.height_cm || 170,
    goal: VALID_GOALS.includes(profile.goal) ? profile.goal : 'mantenimiento',
  };
}

// Trae una rutina (de un usuario concreto) con sus ejercicios anidados en
// un solo viaje a la BD.
async function fetchRoutineById(id, userId) {
  const { rows } = await db.query(
    `SELECT r.id, r.name, r.muscle_groups, r.created_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', re.id,
              'exerciseId', re.exercise_id,
              'name', e.name,
              'muscleGroup', e.muscle_group,
              'unit', e.unit,
              'sets', re.suggested_sets,
              'reps', re.suggested_reps,
              'weightKg', re.suggested_weight,
              'position', re.position
            ) ORDER BY re.position
          ) FILTER (WHERE re.id IS NOT NULL), '[]'
        ) AS exercises
     FROM routines r
     LEFT JOIN routine_exercises re ON re.routine_id = r.id
     LEFT JOIN exercises e ON e.id = re.exercise_id
     WHERE r.id = $1 AND r.user_id = $2
     GROUP BY r.id`,
    [id, userId]
  );
  return rows[0];
}

// --------------------------------------------------------------------------
// Autenticación
// --------------------------------------------------------------------------

// Expone si Google Sign-In está configurado, para que el frontend decida si
// mostrar el botón (sin este endpoint, el frontend no sabría si el
// GOOGLE_CLIENT_ID existe, ya que las variables de entorno del servidor no
// son visibles directamente en el navegador).
app.get('/api/auth/config', (req, res) => {
  res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null });
});

app.get('/api/auth/me', async (req, res, next) => {
  try {
    if (!req.session.userId) return res.json(null);
    const { rows } = await db.query('SELECT id, email, has_seen_onboarding FROM users WHERE id = $1', [
      req.session.userId,
    ]);
    if (!rows[0]) {
      req.session.destroy(() => {});
      return res.json(null);
    }
    res.json({ id: rows[0].id, email: rows[0].email, hasSeenOnboarding: rows[0].has_seen_onboarding });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Ingresa un correo válido.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      const { rows } = await db.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, has_seen_onboarding',
        [email, passwordHash]
      );
      user = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });
      }
      throw err;
    }

    await db.query('INSERT INTO user_profile (user_id) VALUES ($1)', [user.id]);

    req.session.userId = user.id;
    res.status(201).json({ id: user.id, email: user.email, hasSeenOnboarding: user.has_seen_onboarding });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
    }

    const { rows } = await db.query(
      'SELECT id, email, password_hash, has_seen_onboarding FROM users WHERE email = $1',
      [email]
    );
    const user = rows[0];
    // Mismo mensaje tanto si el correo no existe como si la contraseña es
    // incorrecta, para no revelar qué correos están registrados.
    if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    req.session.userId = user.id;
    res.json({ id: user.id, email: user.email, hasSeenOnboarding: user.has_seen_onboarding });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/google -> Verifica un ID token de Google Identity Services
// y crea sesión (creando la cuenta si es la primera vez, o vinculándola si
// ya existía una cuenta con ese correo hecha por email/contraseña).
app.post('/api/auth/google', async (req, res, next) => {
  try {
    const credential = req.body.credential;
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ error: 'Falta el token de Google.' });
    }
    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(503).json({ error: 'El inicio de sesión con Google no está configurado en este servidor.' });
    }

    // Verificamos el token directamente con el endpoint público de Google en
    // vez de agregar la librería oficial completa solo para esto.
    let payload;
    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) throw new Error('token inválido');
      payload = await verifyRes.json();
    } catch {
      return res.status(401).json({ error: 'No se pudo verificar la sesión de Google.' });
    }

    if (payload.aud !== process.env.GOOGLE_CLIENT_ID) {
      return res.status(401).json({ error: 'El token de Google no corresponde a esta aplicación.' });
    }
    if (payload.email_verified !== 'true' && payload.email_verified !== true) {
      return res.status(401).json({ error: 'Tu correo de Google no está verificado.' });
    }

    const email = String(payload.email).toLowerCase();
    const googleId = payload.sub;

    let user;
    let { rows } = await db.query('SELECT id, email, has_seen_onboarding FROM users WHERE google_id = $1', [
      googleId,
    ]);
    user = rows[0];

    if (!user) {
      ({ rows } = await db.query('SELECT id, email, has_seen_onboarding FROM users WHERE email = $1', [email]));
      user = rows[0];

      if (user) {
        // Ya existía una cuenta con ese correo (creada con contraseña):
        // la vinculamos con esta cuenta de Google.
        await db.query('UPDATE users SET google_id = $1 WHERE id = $2', [googleId, user.id]);
      } else {
        ({ rows } = await db.query(
          'INSERT INTO users (email, google_id) VALUES ($1, $2) RETURNING id, email, has_seen_onboarding',
          [email, googleId]
        ));
        user = rows[0];
        await db.query('INSERT INTO user_profile (user_id) VALUES ($1)', [user.id]);
      }
    }

    req.session.userId = user.id;
    res.json({ id: user.id, email: user.email, hasSeenOnboarding: user.has_seen_onboarding });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.status(204).end();
  });
});

app.post('/api/auth/onboarding-complete', requireAuth, async (req, res, next) => {
  try {
    await db.query('UPDATE users SET has_seen_onboarding = TRUE WHERE id = $1', [req.session.userId]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// A partir de aquí, todas las rutas requieren sesión iniciada.
// --------------------------------------------------------------------------

// --------------------------------------------------------------------------
// Perfil de usuario
// --------------------------------------------------------------------------
app.get('/api/profile', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT user_id AS id, name, age, weight_kg, height_cm, goal FROM user_profile WHERE user_id = $1',
      [req.session.userId]
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

app.put('/api/profile', requireAuth, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 80) || null : null;

    const age = req.body.age === '' || req.body.age === null || req.body.age === undefined ? null : Number(req.body.age);
    if (age !== null && (!Number.isInteger(age) || age < 10 || age > 100)) {
      return res.status(400).json({ error: 'La edad debe ser un número entero entre 10 y 100.' });
    }

    const weightKg =
      req.body.weightKg === '' || req.body.weightKg === null || req.body.weightKg === undefined
        ? null
        : Number(req.body.weightKg);
    if (weightKg !== null && (Number.isNaN(weightKg) || weightKg <= 0 || weightKg > 400)) {
      return res.status(400).json({ error: 'El peso debe ser un número válido en kg.' });
    }

    const heightCm =
      req.body.heightCm === '' || req.body.heightCm === null || req.body.heightCm === undefined
        ? null
        : Number(req.body.heightCm);
    if (heightCm !== null && (Number.isNaN(heightCm) || heightCm <= 0 || heightCm > 260)) {
      return res.status(400).json({ error: 'La altura debe ser un número válido en cm.' });
    }

    const goal = req.body.goal || null;
    if (goal !== null && !VALID_GOALS.includes(goal)) {
      return res.status(400).json({ error: 'El objetivo no es válido.' });
    }

    // Si el peso cambió, lo sumamos también al historial de seguimiento de peso.
    const current = await db.query('SELECT weight_kg FROM user_profile WHERE user_id = $1', [req.session.userId]);
    const previousWeight = current.rows[0] ? current.rows[0].weight_kg : null;

    const { rows } = await db.query(
      `UPDATE user_profile
       SET name = $1, age = $2, weight_kg = $3, height_cm = $4, goal = $5, updated_at = NOW()
       WHERE user_id = $6
       RETURNING user_id AS id, name, age, weight_kg, height_cm, goal`,
      [name, age, weightKg, heightCm, goal, req.session.userId]
    );

    if (weightKg !== null && weightKg !== previousWeight) {
      await db.query('INSERT INTO weight_logs (user_id, weight_kg) VALUES ($1, $2)', [req.session.userId, weightKg]);
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Librería de ejercicios (compartida: no depende del usuario)
// --------------------------------------------------------------------------
app.get('/api/exercises', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, name, muscle_group, instructions, intensity_tier, unit FROM exercises ORDER BY muscle_group, name'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Generador de rutinas
// --------------------------------------------------------------------------

// POST /api/routines/generate -> Propone una rutina (NO la guarda todavía).
app.post('/api/routines/generate', requireAuth, async (req, res, next) => {
  try {
    const muscleGroups = Array.isArray(req.body.muscleGroups)
      ? req.body.muscleGroups.filter((g) => MUSCLE_GROUPS.includes(g))
      : [];
    if (muscleGroups.length === 0) {
      return res.status(400).json({ error: 'Elige al menos un grupo muscular.' });
    }

    const profile = await getProfileWithDefaults(req.session.userId);
    const { rows: candidates } = await db.query('SELECT * FROM exercises WHERE muscle_group = ANY($1)', [
      muscleGroups,
    ]);
    if (candidates.length === 0) {
      return res.status(400).json({ error: 'No hay ejercicios disponibles para esos grupos musculares.' });
    }

    const picked = pickExercisesForGroups(candidates, muscleGroups, 5);

    const exercises = [];
    for (const ex of picked) {
      const { sets, reps } = suggestSetsReps(profile.goal, ex.unit);
      const { rows: recordRows } = await db.query(
        'SELECT weight_kg FROM personal_records WHERE exercise_id = $1 AND user_id = $2',
        [ex.id, req.session.userId]
      );
      const priorWeight = recordRows[0] ? recordRows[0].weight_kg : null;
      const weightKg = suggestWeight(ex.intensity_tier, profile, priorWeight);

      exercises.push({
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: ex.muscle_group,
        unit: ex.unit,
        sets,
        reps,
        weightKg,
      });
    }

    res.json({ muscleGroups, exercises });
  } catch (err) {
    next(err);
  }
});

// GET /api/routines -> Lista las rutinas guardadas del usuario con sus ejercicios.
app.get('/api/routines', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT r.id, r.name, r.muscle_groups, r.created_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', re.id,
              'exerciseId', re.exercise_id,
              'name', e.name,
              'muscleGroup', e.muscle_group,
              'unit', e.unit,
              'sets', re.suggested_sets,
              'reps', re.suggested_reps,
              'weightKg', re.suggested_weight,
              'position', re.position
            ) ORDER BY re.position
          ) FILTER (WHERE re.id IS NOT NULL), '[]'
        ) AS exercises
      FROM routines r
      LEFT JOIN routine_exercises re ON re.routine_id = r.id
      LEFT JOIN exercises e ON e.id = re.exercise_id
      WHERE r.user_id = $1
      GROUP BY r.id
      ORDER BY r.created_at DESC`,
      [req.session.userId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/routines -> Guarda una rutina (generada y luego confirmada).
app.post('/api/routines', requireAuth, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'El nombre de la rutina es obligatorio.' });
    }

    const muscleGroups = Array.isArray(req.body.muscleGroups)
      ? req.body.muscleGroups.filter((g) => MUSCLE_GROUPS.includes(g))
      : [];
    const rawExercises = Array.isArray(req.body.exercises) ? req.body.exercises : [];
    if (rawExercises.length === 0) {
      return res.status(400).json({ error: 'La rutina necesita al menos un ejercicio.' });
    }

    // Validamos todo ANTES de escribir nada, para no dejar una rutina a medias.
    const exercises = [];
    for (const ex of rawExercises) {
      const exerciseId = Number(ex.exerciseId);
      const sets = Number(ex.sets);
      const reps = Number(ex.reps);
      const weightKg = Number(ex.weightKg) || 0;
      if (!Number.isInteger(exerciseId) || !Number.isInteger(sets) || sets <= 0 || !Number.isInteger(reps) || reps <= 0) {
        return res.status(400).json({ error: 'Cada ejercicio necesita sets y reps válidos.' });
      }
      exercises.push({ exerciseId, sets, reps, weightKg });
    }

    const { rows } = await db.query(
      'INSERT INTO routines (user_id, name, muscle_groups) VALUES ($1, $2, $3) RETURNING id',
      [req.session.userId, name, muscleGroups]
    );
    const routineId = rows[0].id;

    let position = 0;
    for (const ex of exercises) {
      await db.query(
        `INSERT INTO routine_exercises (routine_id, exercise_id, position, suggested_sets, suggested_reps, suggested_weight)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [routineId, ex.exerciseId, position++, ex.sets, ex.reps, ex.weightKg]
      );
    }

    res.status(201).json(await fetchRoutineById(routineId, req.session.userId));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/routines/:id
app.delete('/api/routines/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const { rowCount } = await db.query('DELETE FROM routines WHERE id = $1 AND user_id = $2', [
      id,
      req.session.userId,
    ]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Rutina no encontrada.' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Entrenamientos registrados
// --------------------------------------------------------------------------

// GET /api/workouts -> Historial reciente (últimos 10) + el total histórico
// del usuario, para poder mostrar un contador real en el panel de Inicio.
app.get('/api/workouts', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT w.id, w.routine_name, w.duration_seconds, w.created_at,
        COALESCE(
          json_agg(
            json_build_object('exerciseName', we.exercise_name, 'sets', we.sets, 'reps', we.reps, 'weightKg', we.weight_kg)
          ) FILTER (WHERE we.id IS NOT NULL), '[]'
        ) AS exercises
      FROM workouts w
      LEFT JOIN workout_exercises we ON we.workout_id = w.id
      WHERE w.user_id = $1
      GROUP BY w.id
      ORDER BY w.created_at DESC
      LIMIT 10`,
      [req.session.userId]
    );
    const { rows: countRows } = await db.query('SELECT COUNT(*)::int AS total FROM workouts WHERE user_id = $1', [
      req.session.userId,
    ]);
    res.json({ total: countRows[0].total, items: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/workouts -> Guarda un entrenamiento terminado: crea el registro,
// detecta y actualiza récords personales, y suma la racha de días entrenando.
app.post('/api/workouts', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const routineName =
      typeof req.body.routineName === 'string' && req.body.routineName.trim()
        ? req.body.routineName.trim()
        : 'Entrenamiento libre';
    const routineId = Number.isInteger(Number(req.body.routineId)) && req.body.routineId ? Number(req.body.routineId) : null;
    const durationSeconds = Math.max(0, Number(req.body.durationSeconds) || 0);
    const rawExercises = Array.isArray(req.body.exercises) ? req.body.exercises : [];

    if (rawExercises.length === 0) {
      return res.status(400).json({ error: 'Registra al menos un ejercicio para guardar el entrenamiento.' });
    }

    const exercises = [];
    for (const ex of rawExercises) {
      const exerciseName = typeof ex.exerciseName === 'string' ? ex.exerciseName.trim() : '';
      const sets = Number(ex.sets);
      const reps = Number(ex.reps);
      const weightKg = Number(ex.weightKg) || 0;
      if (!exerciseName || !Number.isInteger(sets) || sets <= 0 || !Number.isInteger(reps) || reps <= 0) {
        return res.status(400).json({ error: 'Cada ejercicio necesita nombre, sets y reps válidos.' });
      }
      exercises.push({
        exerciseId: Number.isInteger(Number(ex.exerciseId)) ? Number(ex.exerciseId) : null,
        exerciseName,
        sets,
        reps,
        weightKg,
      });
    }

    const { rows } = await db.query(
      'INSERT INTO workouts (user_id, routine_id, routine_name, duration_seconds) VALUES ($1, $2, $3, $4) RETURNING id, routine_name, duration_seconds, created_at',
      [userId, routineId, routineName, durationSeconds]
    );
    const workout = rows[0];

    const newRecords = [];
    for (const ex of exercises) {
      await db.query(
        'INSERT INTO workout_exercises (workout_id, exercise_id, exercise_name, sets, reps, weight_kg) VALUES ($1, $2, $3, $4, $5, $6)',
        [workout.id, ex.exerciseId, ex.exerciseName, ex.sets, ex.reps, ex.weightKg]
      );

      if (ex.exerciseId && ex.weightKg > 0) {
        const { rows: existing } = await db.query(
          'SELECT weight_kg FROM personal_records WHERE exercise_id = $1 AND user_id = $2',
          [ex.exerciseId, userId]
        );
        const isNewRecord = existing.length === 0 || existing[0].weight_kg < ex.weightKg;
        if (isNewRecord) {
          await db.query(
            `INSERT INTO personal_records (user_id, exercise_id, exercise_name, weight_kg, reps, workout_id, achieved_at)
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             ON CONFLICT (user_id, exercise_id) DO UPDATE
               SET weight_kg = EXCLUDED.weight_kg, reps = EXCLUDED.reps, workout_id = EXCLUDED.workout_id, achieved_at = NOW()`,
            [userId, ex.exerciseId, ex.exerciseName, ex.weightKg, ex.reps, workout.id]
          );
          newRecords.push({ exerciseName: ex.exerciseName, weightKg: ex.weightKg });
        }
      }
    }

    const streak = await db.bumpStreak(userId);

    res.status(201).json({ workout, newRecords, streak });
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Seguimiento de peso corporal
// --------------------------------------------------------------------------

// GET /api/weight-logs -> Últimos 30 registros del usuario, en orden cronológico.
app.get('/api/weight-logs', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, weight_kg, logged_at FROM (
        SELECT id, weight_kg, logged_at FROM weight_logs WHERE user_id = $1 ORDER BY logged_at DESC LIMIT 30
      ) recent
      ORDER BY logged_at ASC`,
      [req.session.userId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/weight-logs -> Registra un peso nuevo y actualiza el perfil.
app.post('/api/weight-logs', requireAuth, async (req, res, next) => {
  try {
    const weightKg = Number(req.body.weightKg);
    if (Number.isNaN(weightKg) || weightKg <= 0 || weightKg > 400) {
      return res.status(400).json({ error: 'El peso debe ser un número válido en kg.' });
    }

    const { rows } = await db.query(
      'INSERT INTO weight_logs (user_id, weight_kg) VALUES ($1, $2) RETURNING id, weight_kg, logged_at',
      [req.session.userId, weightKg]
    );
    await db.query('UPDATE user_profile SET weight_kg = $1, updated_at = NOW() WHERE user_id = $2', [
      weightKg,
      req.session.userId,
    ]);

    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Récords personales
// --------------------------------------------------------------------------
app.get('/api/records', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT pr.id, pr.exercise_id, pr.exercise_name, pr.weight_kg, pr.reps, pr.achieved_at, e.muscle_group
      FROM personal_records pr
      LEFT JOIN exercises e ON e.id = pr.exercise_id
      WHERE pr.user_id = $1
      ORDER BY pr.achieved_at DESC`,
      [req.session.userId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Racha de días consecutivos entrenando
// --------------------------------------------------------------------------
app.get('/api/streak', requireAuth, async (req, res, next) => {
  try {
    const streak = await db.getStreak(req.session.userId);
    res.json({ streak });
  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------------------------------
// Manejador de errores centralizado
// --------------------------------------------------------------------------
app.use((err, req, res, next) => {
  console.error('[ERROR]', err);

  if (db.isConnectionError(err)) {
    return res.status(503).json({
      error: 'No se pudo conectar con la base de datos. Intenta de nuevo en unos segundos.',
    });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Referencia inválida (por ejemplo, un ejercicio que ya no existe).' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Ya existe un registro con ese valor único.' });
  }

  res.status(500).json({ error: 'Error interno del servidor.' });
});

// --------------------------------------------------------------------------
// Arranque del servidor
// --------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;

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
