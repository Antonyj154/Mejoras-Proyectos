# Portal de Gestión de Mejoras · MGI

Aplicación web para administrar las iniciativas de **Transformación y Mejora Continua** con el
Modelo de Gestión de Implementaciones (6 fases), su **claqueta ejecutiva** interactiva y la
gestión de tareas con **columnas personalizadas por mejora**.

El sitio es estático: el navegador habla directo con **Supabase** (Postgres). No hay servidor
que alojar.

## Arquitectura

| Capa | Tecnología | Carpeta |
|---|---|---|
| Interfaz | React 19 + TypeScript + Tailwind CSS 4 + TanStack Query + dnd-kit | `src/` |
| Datos | Supabase Postgres, consultado con `@supabase/supabase-js` | `src/lib/supabase.ts`, `src/api/` |
| Esquema | Migraciones SQL, triggers y funciones `rpc` | `supabase/migrations/` |
| Compartido | Catálogo de fases, tipos, validaciones y reglas derivadas | `shared/` |

Las reglas derivadas (estado y fechas de fase, avance, próximos pasos) viven en `shared/logic.ts`
y se calculan siempre desde las tareas: no se guardan duplicadas. Cada mutación vuelve a leer el
detalle completo de la mejora, así la claqueta y las tareas quedan sincronizadas sin recargar.

Las operaciones de varios pasos (crear la mejora con sus 6 fases, reordenar, crear una columna y
sus valores vacíos, cambiar el tipo de una columna y migrar sus valores, etc.) son funciones de
Postgres y se llaman con `supabase.rpc`, dentro de una sola transacción.

### Modelo de datos

```
fases_catalogo (numero, nombre, descripcion)          ← 6 fases fijas
mejoras ─┬─< fases (mejora_id, numero, evidencia_avance, factor_evidencia)  UNIQUE(mejora_id, numero)
         │      └─< tareas (fase_id, nombre, estado, fecha_inicio, fecha_fin, orden)
         │              └─< valores (tarea_id, columna_id, valor)
         ├─< columnas (mejora_id, nombre, tipo, opciones, orden)  ──┘
         └─< riesgos (mejora_id, descripcion, resuelto, orden)
```

- Identificadores `bigint generated always as identity`. Fechas de negocio en `date`; marcas de tiempo en `timestamptz`.
- Todas las relaciones usan `ON DELETE CASCADE`: eliminar una mejora elimina fases, tareas, valores, columnas y riesgos. La columna marcada como responsable usa `ON DELETE SET NULL`.
- Un trigger impide borrar fases sueltas. Otro impide asignar a una tarea valores de columnas de otra mejora.
- `CHECK` de estados válidos y de `fecha_fin >= fecha_inicio`.
- Al crear una mejora, la función `crear_mejora` inserta las 6 fases en la misma transacción.

### Seguridad (RLS)

La aplicación **no tiene login**. RLS está activado en todas las tablas, con políticas que dan
acceso completo a los roles `anon` y `authenticated`. Es una herramienta interna: quien tenga la
clave publicable puede leer y modificar los datos.

**Conviene agregar Supabase Auth** y sustituir esas políticas por reglas por usuario. No desactives RLS.

La clave que usa el navegador es la **clave publicable** (`sb_publishable_…`). No pongas la clave
secreta en el frontend ni en el repositorio.

## Requisitos

- Node.js 20 o superior (probado con Node 22)
- Proyecto Supabase con las migraciones aplicadas

## Puesta en marcha

```bash
npm install
npm run dev
```

Abre [http://localhost:5173/Mejoras-Proyectos/](http://localhost:5173/Mejoras-Proyectos/).
La ruta base es la de GitHub Pages. El enrutado usa el hash (`#/mejoras/1`), así que no hace falta
un servidor que reescriba rutas.

Compilar y revisar tipos:

```bash
npm run typecheck
npm run build
npm run preview    # http://localhost:4173/Mejoras-Proyectos/
```

### Variables de entorno

Opcionales. Si no existen, se usan los valores de `.env.example` (también están en el código):

```bash
cp .env.example .env.local
```

```
VITE_SUPABASE_URL=https://sgfsyjkiblqpcoyvmeeo.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_DXmoCoZDBfVIxVK6umM4xw_flikuP5l
```

Vite las incrusta en el sitio al compilar. Son valores públicos. La clave publicable de este
proyecto ya responde en la API de datos. Si alguna versión del cliente no la aceptara, sustituye
`VITE_SUPABASE_PUBLISHABLE_KEY` por la clave anon heredada del panel (Settings → API Keys). No
subas la clave secreta.

## Supabase

El proyecto ya existe y la base está vacía. Aplica estos archivos **en este orden** en el editor
SQL (o con `supabase db push` si usas la CLI contra ese proyecto):

1. `supabase/migrations/20261209220000_esquema.sql`
2. `supabase/migrations/20261209220100_funciones.sql`

El primero crea tablas, checks, cascades, triggers, RLS, permisos de `anon` / `authenticated` y
el catálogo de las 6 fases. El segundo crea las funciones que usa la interfaz.

Datos de ejemplo (opcional), después de las migraciones:

3. `supabase/seed.sql`

Si la mejora «Automatización de conciliaciones bancarias» ya existe, el script no duplica nada.

## Despliegue en GitHub Pages

El flujo `.github/workflows/pages.yml` publica `dist/` en cada push a `main`.

Paso manual, una sola vez: en el repositorio, **Settings → Pages → Build and deployment → Source:
GitHub Actions**. Sin eso el workflow no tiene dónde publicar.

El sitio queda en `https://antonyj154.github.io/Mejoras-Proyectos/`.

## Reglas de negocio

- Una mejora se crea solo con su nombre; las 6 fases nacen en la misma transacción.
- **Estado de fase:** sin tareas o ninguna iniciada → *Sin iniciar*; todas «Lista» → *Completada*; el resto → *En curso*.
- **Fechas de fase:** inicio de la primera tarea y fin de la última, según el orden de la lista (solo lectura). Si alguna tarea queda fuera de ese rango se muestra un aviso.
- **Próximos pasos:** tareas no «Lista» con fecha de fin, de la más próxima a la más lejana. El responsable sale de la columna personalizada marcada como tal (se marca sola si creas una columna de texto o lista cuyo nombre contiene «Responsable»).
- **Columnas:** Texto, Fecha, Duración (días), Lista desplegable, Check y Porcentaje. Al cambiar el tipo se conservan los valores compatibles; los demás quedan vacíos. Máximo 40 columnas por mejora.
