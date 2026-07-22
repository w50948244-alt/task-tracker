# Task Tracker

Lista de tareas full-stack lista para producción: **Node.js + Express + PostgreSQL** en el backend y **HTML/CSS/JavaScript vanilla** (tema oscuro, responsive) en el frontend, todo servido desde el mismo servidor.

## Características

- API REST completa: crear, listar, editar, marcar como completada/pendiente y borrar tareas.
- Frontend sin frameworks, con filtros (todas / pendientes / completadas), edición en línea (doble clic) y contador visible de tareas pendientes vs completadas.
- Mensaje de carga mientras se conecta por primera vez, y aviso claro con botón de "Reintentar" si la base de datos no responde.
- Interfaz responsive: se ve bien en móvil y escritorio.
- Solo dos dependencias en producción (`express` y `pg`): las variables de entorno se cargan con la flag nativa de Node, sin necesitar `dotenv`.
- Listo para desplegar en Railway (usa `DATABASE_URL` y `PORT` automáticamente).

## Estructura

```
task-tracker/
├── server.js          # Servidor Express + rutas de la API
├── db.js              # Conexión y consultas a PostgreSQL
├── public/            # Frontend estático
│   ├── index.html
│   ├── style.css
│   └── app.js
├── .env.example       # Variables de entorno necesarias
├── .gitignore
└── package.json
```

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

   Edita `.env` y ajusta `DATABASE_URL`. La tabla `tasks` se crea sola al arrancar; si la base de datos aún no está lista, el servidor reintenta unas cuantas veces antes de fallar con un mensaje claro.

3. Arranca el servidor:

   ```bash
   npm start        # producción
   npm run dev      # desarrollo (recarga automática con node --watch)
   ```

   Ambos comandos cargan automáticamente el archivo `.env` si existe.

4. Abre <http://localhost:3000>.

## API REST

| Método | Ruta             | Descripción                              | Cuerpo (JSON)                          |
| ------ | ---------------- | ---------------------------------------- | -------------------------------------- |
| GET    | `/api/tasks`     | Lista todas las tareas                   | —                                      |
| POST   | `/api/tasks`     | Crea una tarea                           | `{ "title": "..." }`                   |
| PATCH  | `/api/tasks/:id` | Edita título y/o estado (parcial)        | `{ "title": "..." , "completed": true }` |
| DELETE | `/api/tasks/:id` | Borra una tarea                          | —                                      |

## Despliegue en Railway

1. Sube el repositorio a GitHub y crea un proyecto nuevo en Railway a partir de él.
2. Añade el plugin **PostgreSQL**: Railway generará la variable `DATABASE_URL` automáticamente.
3. Railway también inyecta `PORT`. El comando de arranque es `npm start` (definido en `package.json`).

## Licencia

MIT
