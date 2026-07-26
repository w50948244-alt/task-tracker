# RomanoFit

App de fitness full-stack lista para producción: **Node.js + Express + PostgreSQL** en el backend y **HTML/CSS/JavaScript vanilla** (módulos ES nativos, sin frameworks ni build tools) en el frontend, todo servido desde el mismo servidor.

## Características

- **Perfil de usuario**: nombre, edad, peso, altura y objetivo (ganar músculo / perder grasa / mantenimiento).
- **Librería de 33 ejercicios** organizados en 7 grupos musculares (Pecho, Espalda, Pierna, Hombro, Brazo, Core, Cardio), cada uno con una guía corta de ejecución.
- **Generador de rutinas**: elige uno o varios grupos musculares y la app arma una rutina de 4-5 ejercicios con sets/reps/peso sugeridos según tu perfil (peso corporal, edad, objetivo) y tus récords previos en cada ejercicio.
- **Entrenar**: elige una rutina guardada, registra sets/reps/kg reales con un cronómetro en vivo, y guarda el entrenamiento como historial.
- **Récords personales**: se detectan automáticamente cuando superas tu propio peso máximo en un ejercicio, con una celebración animada al terminar el entrenamiento.
- **Seguimiento de peso corporal** con una gráfica de evolución (SVG puro, sin librerías).
- **Racha de días entrenando**, guardada en PostgreSQL.
- Tema oscuro con acento rojo, tipo app móvil, con barra de navegación inferior fija (Inicio / Rutinas / Entrenar / Progreso / Perfil).
- Mobile-first y responsive, con skeleton loaders y animaciones suaves en toda la interfaz.
- Solo dos dependencias en producción (`express` y `pg`): las variables de entorno se cargan con la flag nativa de Node, sin necesitar `dotenv`.
- Listo para desplegar en Railway (usa `DATABASE_URL` y `PORT` automáticamente). El esquema de la base de datos se migra solo al arrancar.

## Estructura

```
task-tracker/
├── server.js              # Servidor Express + rutas de la API
├── db.js                  # Conexión, esquema y migraciones de PostgreSQL
├── public/
│   ├── index.html
│   ├── style.css
│   └── js/
│       ├── app.js         # Punto de entrada: conecta navegación y arranque
│       ├── router.js      # Cambio entre las 5 vistas
│       ├── api.js         # Toda la comunicación con la API REST
│       ├── state.js       # Estado en memoria compartido
│       ├── ui.js          # Banner de error, animaciones de borrado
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

2. Copia el archivo de ejemplo y coloca tu cadena de conexión de PostgreSQL:

   ```bash
   cp .env.example .env
   ```

   Edita `.env` y ajusta `DATABASE_URL`.

3. Arranca el servidor:

   ```bash
   npm start        # producción
   npm run dev      # desarrollo (recarga automática con node --watch)
   ```

4. Abre <http://localhost:3000>.

## API REST

| Método | Ruta                    | Descripción                                                    |
| ------ | ----------------------- | ---------------------------------------------------------------- |
| GET    | `/api/profile`          | Perfil del usuario                                                |
| PUT    | `/api/profile`          | Actualiza el perfil (si cambia el peso, también lo registra en el historial) |
| GET    | `/api/exercises`        | Librería de ejercicios (33, con instrucciones)                    |
| POST   | `/api/routines/generate`| Propone una rutina según grupos musculares (no la guarda)         |
| GET    | `/api/routines`         | Lista las rutinas guardadas con sus ejercicios                    |
| POST   | `/api/routines`         | Guarda una rutina                                                  |
| DELETE | `/api/routines/:id`     | Borra una rutina                                                   |
| GET    | `/api/workouts`         | Historial reciente (últimos 10) + total de entrenamientos         |
| POST   | `/api/workouts`         | Guarda un entrenamiento: detecta récords y suma la racha           |
| GET    | `/api/weight-logs`      | Últimos 30 registros de peso corporal                              |
| POST   | `/api/weight-logs`      | Registra un peso nuevo (y actualiza el perfil)                     |
| GET    | `/api/records`          | Récords personales (peso máximo por ejercicio)                     |
| GET    | `/api/streak`           | Racha de días consecutivos entrenando                              |

## Cómo se sugiere el peso de una rutina

Al generar una rutina, cada ejercicio recibe sets/reps según tu objetivo, y un peso sugerido calculado así:

- Si ya tienes un **récord personal** en ese ejercicio, se sugiere un porcentaje de ese récord (85% para ganar músculo, 75% mantenimiento, 65% perder grasa).
- Si no, se estima a partir de tu **peso corporal** y el tipo de ejercicio (los compuestos con barra mueven más peso relativo que los de aislamiento), ajustado levemente por edad.
- Los ejercicios de peso corporal (dominadas, plancha, cardio) no sugieren peso adicional.

Es un punto de partida razonable, no una prescripción exacta — siempre editable antes de guardar la rutina o al entrenar.

## Migraciones de base de datos

No hace falta correr ningún comando SQL manual. `db.js` ejecuta al arrancar (`initDb()`) sentencias `CREATE TABLE IF NOT EXISTS`, que son idempotentes y se aplican solas en cada despliegue.

**Aviso importante:** esta versión reemplazó la app anterior (una lista de tareas) por esta app de fitness. `initDb()` incluye `DROP TABLE IF EXISTS tasks, categories, app_state` al arrancar, para limpiar el esquema viejo que ya no se usa. Esto borra permanentemente cualquier dato de tareas que hubiera en la base de datos la primera vez que se despliegue esta versión. Si te importaban esos datos, haz un respaldo antes de desplegar; si no, no necesitas hacer nada — la migración corre sola.

## Despliegue en Railway

1. Sube el repositorio a GitHub y crea un proyecto nuevo en Railway a partir de él (o usa el que ya tenías conectado).
2. Si no lo tienes ya, añade el plugin **PostgreSQL**: Railway generará la variable `DATABASE_URL` automáticamente.
3. Railway también inyecta `PORT`. El comando de arranque es `npm start` (definido en `package.json`).
4. Al desplegar, el esquema nuevo (perfil, ejercicios, rutinas, entrenamientos, pesos, récords, racha) se crea solo, y los 33 ejercicios se siembran automáticamente la primera vez.

## Licencia

MIT
