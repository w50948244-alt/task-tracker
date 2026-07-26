# RomanoFit

App de fitness full-stack lista para producción: **Node.js + Express + PostgreSQL** en el backend y **HTML/CSS/JavaScript vanilla** (módulos ES nativos, sin frameworks ni build tools) en el frontend, todo servido desde el mismo servidor. Cuentas de usuario con correo/contraseña y Google Sign-In opcional.

## Características

- **Cuentas de usuario**: registro e inicio de sesión con correo/contraseña (contraseñas encriptadas con `bcrypt`), sesiones guardadas en PostgreSQL (sobreviven a un reinicio del servidor), y botón de "Continuar con Google" opcional. Cada usuario ve solo sus propias rutinas, entrenamientos, pesos y récords.
- **Tutorial de bienvenida** de 4 pasos que aparece automáticamente solo la primera vez que un usuario crea su cuenta (saltable, no vuelve a aparecer).
- **Perfil de usuario**: nombre, edad, peso, altura y objetivo (ganar músculo / perder grasa / mantenimiento).
- **Librería de 33 ejercicios** organizados en 7 grupos musculares (Pecho, Espalda, Pierna, Hombro, Brazo, Core, Cardio), cada uno con una guía corta de ejecución.
- **Generador de rutinas**: elige uno o varios grupos musculares y la app arma una rutina de 4-5 ejercicios con sets/reps/peso sugeridos según tu perfil (peso corporal, edad, objetivo) y tus récords previos en cada ejercicio.
- **Entrenar**: elige una rutina guardada, registra sets/reps/kg reales con un cronómetro en vivo, y guarda el entrenamiento como historial.
- **Récords personales**: se detectan automáticamente cuando superas tu propio peso máximo en un ejercicio, con una celebración animada al terminar el entrenamiento.
- **Seguimiento de peso corporal** con una gráfica de evolución (SVG puro, sin librerías).
- **Racha de días entrenando**, guardada en PostgreSQL.
- **Manejo de errores visible**: cualquier fetch fallido muestra un banner claro en la interfaz (no solo en consola), y cada guardado exitoso muestra una confirmación ("✓ Perfil actualizado"). Los campos inválidos se marcan con un "shake" rojo.
- Tema oscuro con acento rojo, tipo app móvil, con barra de navegación inferior fija (Inicio / Rutinas / Entrenar / Progreso / Perfil).
- **Responsive de verdad**: probado de 320px (celular pequeño) a 1024px+ (laptop), sin textos cortados ni botones apretados. Todos los controles táctiles miden al menos 44×44px. En pantallas grandes la app se ve como una tarjeta centrada de máximo 480px, no estirada.
- Skeleton loaders y animaciones suaves en toda la interfaz.
- Solo cinco dependencias en producción (`express`, `pg`, `bcrypt`, `express-session`, `connect-pg-simple`): las variables de entorno se cargan con la flag nativa de Node, sin necesitar `dotenv`.
- Listo para desplegar en Railway (usa `DATABASE_URL` y `PORT` automáticamente). El esquema de la base de datos se migra solo al arrancar.

## Estructura

```
task-tracker/
├── server.js              # Servidor Express + rutas de la API + sesiones
├── db.js                  # Conexión, esquema y migraciones de PostgreSQL
├── public/
│   ├── index.html
│   ├── style.css
│   └── js/
│       ├── app.js         # Punto de entrada: sesión, navegación, arranque
│       ├── auth.js        # Login/registro, Google Sign-In, logout
│       ├── onboarding.js  # Tutorial de bienvenida
│       ├── router.js      # Cambio entre las 5 vistas
│       ├── api.js         # Toda la comunicación con la API REST
│       ├── state.js       # Estado en memoria compartido
│       ├── ui.js          # Banners de error/éxito, shake, animaciones
│       ├── icons.js       # Iconos SVG inline
│       ├── utils.js       # Formato de fechas/duración, constantes
│       ├── charts.js      # Gráfica de peso corporal (SVG)
│       ├── exercise-row.js # Fila editable de sets/reps/kg (reutilizada)
│       └── views/          # Una vista por pestaña de la barra inferior
│           ├── home.js
│           ├── routines.js
│           ├── train.js
│           ├── progress.js
│           └── profile.js
├── .env.example
├── .gitignore
└── package.json
```

El frontend usa **módulos ES nativos** (`<script type="module">`), soportados directamente por el navegador: no hace falta ningún bundler ni paso de compilación.

## Requisitos

- Node.js 20.6 o superior (usa la flag nativa `--env-file-if-exists`, por eso no hace falta `dotenv`).
- Una base de datos PostgreSQL accesible.

## Puesta en marcha (local)

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Copia el archivo de ejemplo y completa los valores:

   ```bash
   cp .env.example .env
   ```

   Como mínimo, ajusta `DATABASE_URL`. `SESSION_SECRET` y `GOOGLE_CLIENT_ID` son opcionales en desarrollo (ver más abajo).

3. Arranca el servidor:

   ```bash
   npm start        # producción
   npm run dev      # desarrollo (recarga automática con node --watch)
   ```

4. Abre <http://localhost:3000>, crea una cuenta y empieza a usar la app.

## Variables de entorno

| Variable            | Obligatoria | Descripción                                                                 |
| ------------------- | ----------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`      | Sí          | Cadena de conexión de PostgreSQL.                                              |
| `PORT`              | No          | Puerto del servidor. Railway la inyecta sola; en local usa 3000 por defecto.   |
| `SESSION_SECRET`    | Recomendada | Clave para firmar la cookie de sesión. Si falta, arranca igual con un valor por defecto inseguro (con aviso en el log) — no lo dejes así en producción. |
| `GOOGLE_CLIENT_ID`  | No          | Habilita el botón "Continuar con Google". Si falta, el botón simplemente no aparece y el login por correo sigue funcionando normalmente. |

## API REST

| Método | Ruta                          | Descripción                                                    |
| ------ | ----------------------------- | ---------------------------------------------------------------- |
| GET    | `/api/auth/config`            | Indica si el login con Google está configurado (público)          |
| GET    | `/api/auth/me`                | Usuario de la sesión actual (o `null`)                             |
| POST   | `/api/auth/register`          | Crea una cuenta con correo/contraseña                               |
| POST   | `/api/auth/login`              | Inicia sesión con correo/contraseña                                 |
| POST   | `/api/auth/google`             | Inicia sesión con un ID token de Google Identity Services           |
| POST   | `/api/auth/logout`             | Cierra la sesión                                                     |
| POST   | `/api/auth/onboarding-complete`| Marca que el usuario ya vio (o saltó) el tutorial                   |
| GET    | `/api/profile`                | Perfil del usuario autenticado                                       |
| PUT    | `/api/profile`                | Actualiza el perfil (si cambia el peso, también lo registra)         |
| GET    | `/api/exercises`              | Librería de ejercicios (33, con instrucciones — compartida)          |
| POST   | `/api/routines/generate`      | Propone una rutina según grupos musculares (no la guarda)            |
| GET    | `/api/routines`               | Lista las rutinas guardadas del usuario con sus ejercicios           |
| POST   | `/api/routines`               | Guarda una rutina                                                     |
| DELETE | `/api/routines/:id`           | Borra una rutina del usuario                                          |
| GET    | `/api/workouts`               | Historial reciente (últimos 10) + total de entrenamientos            |
| POST   | `/api/workouts`               | Guarda un entrenamiento: detecta récords y suma la racha              |
| GET    | `/api/weight-logs`            | Últimos 30 registros de peso corporal del usuario                     |
| POST   | `/api/weight-logs`            | Registra un peso nuevo (y actualiza el perfil)                        |
| GET    | `/api/records`                | Récords personales del usuario (peso máximo por ejercicio)            |
| GET    | `/api/streak`                 | Racha de días consecutivos entrenando                                 |

Todas las rutas excepto las de `/api/auth/*` requieren sesión iniciada (devuelven 401 si no).

## Cómo se sugiere el peso de una rutina

Al generar una rutina, cada ejercicio recibe sets/reps según tu objetivo, y un peso sugerido calculado así:

- Si ya tienes un **récord personal** en ese ejercicio, se sugiere un porcentaje de ese récord (85% para ganar músculo, 75% mantenimiento, 65% perder grasa).
- Si no, se estima a partir de tu **peso corporal** y el tipo de ejercicio (los compuestos con barra mueven más peso relativo que los de aislamiento), ajustado levemente por edad.
- Los ejercicios de peso corporal (dominadas, plancha, cardio) no sugieren peso adicional.

Es un punto de partida razonable, no una prescripción exacta — siempre editable antes de guardar la rutina o al entrenar.

## Migraciones de base de datos

No hace falta correr ningún comando SQL manual. `db.js` ejecuta al arrancar (`initDb()`) sentencias `CREATE TABLE IF NOT EXISTS`, que son idempotentes y se aplican solas en cada despliegue. La tabla de sesiones (`session`) la crea automáticamente `connect-pg-simple` la primera vez que se guarda una sesión.

**Aviso importante:** esta versión agrega cuentas de usuario (tabla `users` + una columna `user_id` en rutinas, entrenamientos, pesos y récords). Como las tablas anteriores no tenían ningún concepto de "dueño", `initDb()` las recrea vacías al arrancar (`DROP TABLE IF EXISTS routines, workouts, weight_logs, personal_records, user_profile, app_streak`). Esto borra permanentemente cualquier rutina/entrenamiento/peso/récord que hubiera en la base de datos la primera vez que se despliegue esta versión. La librería de ejercicios (`exercises`) **no** se toca. Si te importaban esos datos, haz un respaldo antes de desplegar; si no, no necesitas hacer nada más — la migración corre sola.

## Despliegue en Railway

1. Sube el repositorio a GitHub y crea un proyecto nuevo en Railway a partir de él (o usa el que ya tenías conectado).
2. Si no lo tienes ya, añade el plugin **PostgreSQL**: Railway generará la variable `DATABASE_URL` automáticamente.
3. En el servicio de la app, ve a **Variables** y agrega:
   - `SESSION_SECRET`: un valor largo y aleatorio (por ejemplo, generado con `openssl rand -hex 32`).
   - `GOOGLE_CLIENT_ID`: opcional, ver la sección siguiente.
4. Railway también inyecta `PORT`. El comando de arranque es `npm start` (definido en `package.json`).
5. Al desplegar, el esquema nuevo se crea solo y los 33 ejercicios se siembran automáticamente la primera vez.

## Activar "Continuar con Google" (opcional)

El botón de Google se oculta solo si no está configurado — la app funciona perfectamente sin él. Para activarlo:

### 1. Google Cloud Console

1. Entra a [console.cloud.google.com](https://console.cloud.google.com/) y crea un proyecto (o usa uno existente).
2. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth**. Configúrala en modo "Externo", completa el nombre de la app y tu correo de soporte.
3. Ve a **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**.
4. Tipo de aplicación: **Aplicación web**.
5. En **Orígenes de JavaScript autorizados**, agrega la URL exacta de tu app (sin ruta al final), por ejemplo:
   - `https://tu-app.up.railway.app` (producción)
   - `http://localhost:3000` (si quieres probarlo en local)
6. En **URI de redireccionamiento autorizados** no hace falta agregar nada: Google Identity Services (el botón moderno "One Tap"/"Sign in with Google" que usa esta app) funciona del lado del cliente y no usa un flujo de redirección tradicional.
7. Guarda y copia el **ID de cliente** (termina en `.apps.googleusercontent.com`).

### 2. Railway

1. En el servicio de la app → **Variables**, agrega `GOOGLE_CLIENT_ID` con el valor que copiaste.
2. Railway va a reiniciar el servicio solo. Una vez arriba, el botón "Continuar con Google" va a aparecer automáticamente en la pantalla de acceso (lo verifica llamando a `GET /api/auth/config`, no hace falta ningún cambio de código).

Si en algún momento quieres desactivarlo, basta con borrar la variable `GOOGLE_CLIENT_ID` de Railway: el botón vuelve a ocultarse solo, sin afectar el login por correo.

## Licencia

MIT
