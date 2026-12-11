# Despliegue: GitHub + Supabase + Vercel

Guía para publicar el portal de Gestión de Mejoras y Proyectos. Supabase aporta solo PostgreSQL.
El inicio de sesión, los usuarios y los roles los gestiona la aplicación (tablas `usuarios` y `sesiones`).
No se usa Supabase Auth ni la API REST de Supabase.

```
Navegador ──HTTPS──▶ Vercel (estáticos de Vite + función Node con Express)
                         │
                         └──TLS──▶ Supavisor, modo transacción, puerto 6543
                                        └── PostgreSQL (proyecto sgfsyjkiblqpcoyvmeeo, us-east-1)
```

La interfaz compilada se sirve desde la CDN. Todo `/api/*` lo atiende **una** función
(`api/index.js`), que carga el paquete `server/handler.js` generado por `npm run build`. `vercel.json` reescribe todo `/api/*` a esa función. El resto de las rutas cae en `index.html`
(la aplicación es una SPA con `BrowserRouter` y base `/`).

El esquema no se pega a mano: en cada arranque en frío la función aplica
`supabase/migrations/*.sql` si aún no están en la tabla `mgi_migraciones`.

---

## 1. Código en GitHub

El repositorio ya contiene esta versión. La rama `main` es la que Vercel debe desplegar.
En **Actions**, el flujo **CI** tiene que terminar en verde: tipos, compilación, pruebas con
PGlite, pruebas contra PostgreSQL 16 y el mismo arranque que usa la función de Vercel
(rol sin superusuario, `/api/salud` y login del administrador).

No subas un archivo `.env`. `.gitignore` ya lo excluye.

## 2. Rol de la base de datos

La aplicación no entra como `postgres`. Usa un rol propio, sin superusuario, que crea y es
dueño de los objetos del esquema `public`. Las migraciones no ejecutan `CREATE EXTENSION`.

En el **SQL Editor** de Supabase (una sola vez, conectado como `postgres`), con una clave larga:

```sql
create role mgi_app login password 'ELIGE_UNA_CLAVE_LARGA'
  nosuperuser nocreatedb nocreaterole;

grant connect on database postgres to mgi_app;
grant usage, create on schema public to mgi_app;
alter role mgi_app set search_path to public;
```

`search_path` queda guardado en el rol: PostgreSQL lo aplica al abrir la sesión del backend.
La aplicación no ejecuta `SET` ni `LISTEN`, y el bloqueo de las migraciones es
`LOCK TABLE` dentro de una transacción (el pooler en modo transacción no conserva estado de sesión).

Si la clave tiene `@`, `#`, `/` o `%`, codifícala en la URL (`@` → `%40`) o elige una clave alfanumérica.

## 3. Cadena de conexión

Proyecto: **sgfsyjkiblqpcoyvmeeo**, región **us-east-1**.

En **Connect** (o *Project Settings → Database*) copia la cadena del **Transaction pooler**,
puerto **6543**. No uses la conexión directa (solo IPv6) ni el Session pooler (puerto 5432):
el modo transacción es el que corresponde a una función que abre y cierra conexiones.

Sustituye el usuario `postgres` por `mgi_app`. La forma es:

```
postgresql://mgi_app.sgfsyjkiblqpcoyvmeeo:CLAVE@aws-0-us-east-1.pooler.supabase.com:6543/postgres
```

El host exacto (`aws-0` o `aws-1`) es el que muestra el panel. El usuario del pooler lleva el
ref del proyecto: `mgi_app.sgfsyjkiblqpcoyvmeeo`.

La aplicación quita `sslmode` de la URL y abre TLS por su cuenta. Sin `DATABASE_SSL_CA` no
verifica la cadena del certificado; con esa variable (PEM, saltos de línea reales o escritos `\n`) sí.

## 4. Proyecto en Vercel

Plan **Hobby**. Importa el repositorio de GitHub. El directorio raíz del proyecto es la raíz
del repositorio (en blanco, o `.`): no hay subcarpeta.

`vercel.json` ya fija el preset, la instalación, la compilación, la salida y la región de la
función (`iad1`, junto a `us-east-1`). Confírmalo en *Settings*:

| Ajuste | Valor |
|---|---|
| Framework Preset | Vite |
| Root Directory | `.` (raíz del repositorio) |
| Node.js Version | 22.x |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

La versión de Node sale de `engines` en `package.json` (`22.x`) y de `.nvmrc`. Hace falta
**22.9 o superior**; la 22.x que instala Vercel lo cumple. Node 24 también arranca el código,
pero el proyecto queda fijado en 22 para coincidir con la CI.

Las variables de entorno van en *Settings → Environment Variables*, para Production
(y Preview, si quieres los despliegues de rama). Vercel define `NODE_ENV=production` en los
despliegues: no hace falta repetirlo, y si lo repites debe valer `production`.

Tras el primer despliegue, abre `https://<proyecto>.vercel.app/api/salud`. Debe responder
`{"ok":true}`. La raíz muestra el login.

### Cómo se enruta

| Petición | Quién responde |
|---|---|
| `/assets/…`, `favicon.svg` y el resto de archivos de `dist/` | CDN, como archivos estáticos |
| `/api` y `/api/*` | La función `api/index.js` (importa `server/handler.js`). La reescritura `/api/(.*)` → `/api?__ruta=$1` va antes del fallback de la SPA. Express reconstruye la ruta original (`/api/auth/login`, `/api/mejoras/1`, …) |
| Cualquier otra ruta (`/`, `/registro`, `/mejoras/1`, …) | `index.html` (rewrite del `vercel.json`) |

`npm run dev` y `npm start` no cambian: en local Express escucha `PORT` (3001) y, si existe `dist/`, también sirve la interfaz. Sin `DATABASE_URL`, el desarrollo sigue usando PGlite. Esa dependencia no entra en el paquete de la función (`excludeFiles`).

## 5. Variables de entorno

La aplicación lee estas variables. «Obligatoria» se refiere al despliegue en Vercel.

| Variable | Obligatoria | Defecto | Para qué |
|---|---|---|---|
| `DATABASE_URL` | Sí | — | Cadena del Transaction pooler (puerto 6543) del rol `mgi_app` |
| `NODE_ENV` | La define Vercel | `development` en local | `production` activa la cookie `Secure` y `trust proxy` |
| `ADMIN_CLAVE_INICIAL` | Sí, si quieres conocer la clave | clave aleatoria solo en los logs | Clave del primer administrador. La cambia al entrar |
| `ADMIN_USUARIO` | No | `admin` | Usuario de ese administrador |
| `DATABASE_POOL_MAX` | No | `1` en Vercel, `5` fuera | Conexiones del pool por instancia. En Hobby deja `1` |
| `SESION_HORAS` | No | `12` | Horas de la sesión sin uso. Se renueva sola |
| `DATABASE_SSL_CA` | No | TLS sin verificar la cadena | PEM del CA de Supabase |
| `DATABASE_SSL` | No | TLS salvo en localhost | `false` solo apaga TLS; no lo uses en Vercel |
| `TRUST_PROXY` | No | `1` en producción o si existe `VERCEL` | Saltos de proxy de los que fiarse. Vercel es 1 |
| `COOKIE_SECURE` | No | `Secure` con HTTPS público | `false` solo si sirves por HTTP |
| `PORT` | No | `3001` | Solo `npm start` / `npm run dev`. Vercel no lo usa |
| `DB_PATH` | No | `./data/pglite` | Solo local, sin `DATABASE_URL` |

Vercel además inyecta `VERCEL`, `VERCEL_ENV` y `VERCEL_URL`. No las definas a mano.
`TEST_DATABASE_URL` solo la usa la CI.

## 6. Migraciones

`npm run build` deja la API en un solo archivo, `server/handler.js`, y la entrada `api/index.js` lo importa con extensión `.js` (Node ESM). Las migraciones van dentro de ese archivo y también en `supabase/migrations`, que Vercel copia a la función. Corren solas, en el primer request de cada instancia, dentro de una transacción:

1. `supabase/migrations/20261210000000_esquema_inicial.sql`
2. `supabase/migrations/20261211000000_fases_plantillas_gestion.sql`

Si el archivo ya está en `mgi_migraciones`, se omite. Volver a arrancar no falla y no
reaplica el SQL. Dos instancias que arrancan a la vez se esperan en el `LOCK TABLE`.

No hace falta ejecutarlas en el SQL Editor. Si aun así las corres a mano, hazlo **conectado
como `mgi_app`**, en ese orden. Si las corre `postgres`, las tablas quedan de su propiedad y
el rol de la aplicación no puede usarlas.

Para un cambio de esquema nuevo, añade un archivo cuyo nombre ordene después de los
existentes (`20270115000000_descripcion.sql`). No edites una migración ya aplicada.
Escríbela idempotente y, en las tablas nuevas, activa RLS
(`alter table … enable row level security`) para que la API pública de Supabase no las vea.

## 7. Primer ingreso

1. Entra con `admin` (o el valor de `ADMIN_USUARIO`) y `ADMIN_CLAVE_INICIAL`.
2. El portal pide cambiar la clave.
3. En **Usuarios** puedes crear cuentas (entregan usuario y clave temporal) o asignar rol
   a quien se registró solo: hasta entonces queda pendiente y no ve mejoras.

La cookie de sesión es `HttpOnly`, `SameSite=Lax` y `Secure`. Express confía en el proxy
(`trust proxy`), así que la IP del límite de intentos es la del cliente y no la de Vercel.

Si se pierde la clave del único administrador: en el SQL Editor, conectado como `mgi_app`,
`delete from usuarios where usuario = 'admin';` y provoca un arranque en frío (un nuevo
despliegue). La creación del administrador corre **una vez por instancia**; una instancia
que ya arrancó no lo vuelve a intentar. Solo ocurre si no queda ningún administrador.

## 8. Operación

- Cada push a `main` despliega en Vercel y lanza la CI.
- El plan Hobby suspende la función sin tráfico. La primera petición vuelve a comprobar
  las migraciones (si ya están, es una consulta) y puede tardar un poco más.
- El límite de intentos de login vive en la memoria de cada instancia. No se comparte entre
  instancias y no tumba el proceso: la lista no pasa de 10 000 claves.
- Supabase pausa los proyectos gratuitos tras una semana sin uso. Se reactivan desde el panel.
- Excel (importar/exportar): se genera y se lee en memoria dentro de la misma función, sin archivos temporales ni
  servicios externos. El archivo viaja en base64 dentro del JSON (máx. 3 MB ≈ 4 MB en base64), por debajo del límite
  de 4,5 MB del cuerpo de una petición en Vercel. No requiere variables ni configuración adicional.
- Respaldo manual:

```bash
pg_dump "$DATABASE_URL" --no-owner --format=custom --file=respaldo-mgi.dump
```

## 9. Comprobación

- [ ] La CI de GitHub está en verde.
- [ ] `/api/salud` responde `{"ok":true}`.
- [ ] `admin` entra, cambia su clave y ve **Usuarios**.
- [ ] Una ruta como `/registro` abre la interfaz, no un 404 de Vercel.
- [ ] En *Gestión de tareas* → **Excel**, la plantilla se descarga y un archivo de prueba se valida e importa.
- [ ] En Supabase → Table Editor las tablas tienen RLS activo.
- [ ] Con la clave `anon` no se leen datos:

```bash
curl "https://sgfsyjkiblqpcoyvmeeo.supabase.co/rest/v1/usuarios" -H "apikey: <anon-key>"
```
