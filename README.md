# RomanoFit

Lista de tareas full-stack lista para producción: **Node.js + Express + PostgreSQL** en el backend y **HTML/CSS/JavaScript vanilla** (tema oscuro, responsive) en el frontend, todo servido desde el mismo servidor.

## Características

- Diseño tipo app móvil premium: tarjetas, iconos SVG inline, tema claro/oscuro alternable (persistido en `localStorage`) y barra de navegación inferior fija (Tareas / Estadísticas).
- Categorías personalizadas con color propio para agrupar tareas, con chips de filtro y un modal de gestión (crear/borrar).
- Prioridad (alta/media/baja) con color distintivo, y fecha límite opcional con aviso visual si la tarea está atrasada.
- Búsqueda rápida de tareas por texto, en tiempo real.
- Panel de estadísticas con una gráfica de barras (SVG, sin librerías) de tareas completadas por día en la última semana, y un resumen por categoría.
- Edición en línea (clic sobre el título) de título, prioridad, fecha límite y categoría, sin borrar la tarea.
- Animación de desvanecido al borrar una tarea, y una confirmación animada (check + destello) al completarla.
- Mensaje motivador y racha de días consecutivos completando al menos una tarea.
- Loading states con skeleton loaders (en vez de texto de "cargando"), y estado vacío con ilustración SVG.
- Frontend sin frameworks: todo HTML, CSS y JavaScript vanilla.
- Solo dos dependencias en producción (`express` y `pg`): las variables de entorno se cargan con la flag nativa de Node, sin necesitar `dotenv`.
- Listo para desplegar en Railway (usa `DATABASE_URL` y `PORT` automáticamente). El esquema de la base de datos se migra solo al arrancar (ver "Migraciones" más abajo).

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

| Método | Ruta                  | Descripción                                            | Cuerpo (JSON)                                                                             |
| ------ | --------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/api/tasks`          | Lista todas las tareas (incluye nombre/color de categoría) | —                                                                                            |
| POST   | `/api/tasks`          | Crea una tarea (`priority`, `dueDate`, `categoryId` opcionales) | `{ "title": "...", "priority": "alta", "dueDate": "2026-08-01", "categoryId": 1 }`           |
| PATCH  | `/api/tasks/:id`      | Edita cualquier subconjunto de campos (parcial)          | `{ "title": "...", "priority": "media", "dueDate": null, "categoryId": null, "completed": true }` |
| DELETE | `/api/tasks/:id`      | Borra una tarea                                          | —                                                                                            |
| GET    | `/api/categories`     | Lista las categorías (orden alfabético)                  | —                                                                                            |
| POST   | `/api/categories`     | Crea una categoría                                       | `{ "name": "Salud", "color": "#06b6d4" }`                                                    |
| DELETE | `/api/categories/:id` | Borra una categoría (sus tareas quedan sin categoría)     | —                                                                                            |
| GET    | `/api/streak`         | Racha de días consecutivos completando tareas             | —                                                                                            |
| GET    | `/api/stats`          | Tareas completadas por día en los últimos 7 días           | —                                                                                            |

`priority` acepta `"alta"`, `"media"` o `"baja"` (por defecto `"media"`). `dueDate` usa el formato `AAAA-MM-DD`; enviar `null` o cadena vacía la borra. `categoryId` acepta el `id` de una categoría existente o `null` para quitarla. `color` debe ser hexadecimal (`#rrggbb`).

## Migraciones de base de datos

No hace falta correr ningún comando SQL manual. `db.js` ejecuta al arrancar (`initDb()`) sentencias `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` y `CREATE TABLE IF NOT EXISTS`, que son idempotentes: no rompen nada si ya existen, y se aplican solas tanto en una base de datos nueva como en una que ya tenía la tabla `tasks` de una versión anterior. Esto incluye la nueva tabla `categories` (con tres categorías de ejemplo sembradas solo si la tabla está vacía) y la columna `tasks.category_id`. Basta con desplegar la nueva versión (o reiniciar el servidor) para que el esquema quede al día.

## Despliegue en Railway

1. Sube el repositorio a GitHub y crea un proyecto nuevo en Railway a partir de él.
2. Añade el plugin **PostgreSQL**: Railway generará la variable `DATABASE_URL` automáticamente.
3. Railway también inyecta `PORT`. El comando de arranque es `npm start` (definido en `package.json`).
4. Al desplegar, la migración del esquema (nuevas columnas de prioridad/fecha límite/racha) corre sola — no se necesita ninguna acción manual.

## Licencia

MIT
