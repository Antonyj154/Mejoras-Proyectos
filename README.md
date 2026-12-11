# Gestión de Mejoras y Proyectos

Aplicación web del área de **Transformación y Mejora Continua** para administrar mejoras y proyectos: claqueta ejecutiva
interactiva, **fases parametrizables**, **plantillas** (Mejora, Proyecto, Seguimiento de actividades, En blanco),
gestión de tareas con filtros y orden, **columnas de gestión** (avance real, esperado y desviación), columnas
personalizadas y **usuarios con roles y equipos**.

> ¿Vas a publicarlo? Sigue la guía paso a paso: **[docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)** (GitHub + Supabase + Vercel).

![Claqueta ejecutiva](docs/capturas/claqueta-hd.png)

## Funcionalidades

- **Inicio de sesión** con usuario y contraseña. Las claves temporales obligan a cambiar la contraseña en el primer ingreso.
- **Registro**: la persona escribe sus nombres y apellidos y recibe su usuario y una clave temporal. Queda
  *pendiente de rol* hasta que el Administrador le asigne uno (mientras tanto puede ingresar y cambiar su clave, pero no ve mejoras).
- **Usuario automático**: inicial del primer nombre + primer apellido + número de letras de los dos nombres y apellidos.
  *Anthony Joel Freyle Aroca → `afreyle22`*. Sin tildes ni espacios (ñ → n). Si ya existe, se agrega una letra: `afreyle22b`, `afreyle22c`…
- **Administración de usuarios** (solo Administrador): crear usuarios (genera usuario + clave temporal para compartir),
  asignar roles, restablecer contraseñas, activar/desactivar y eliminar.
- **Equipo por mejora**: al crear o editar una mejora se agregan personas desde una **lista desplegable de usuarios existentes**,
  con su rol dentro de esa mejora. Cada persona ve solo las mejoras donde está agregada (el Administrador ve todas).
- Claqueta ejecutiva, tareas con estados y fechas, reordenamiento, próximos pasos automáticos,
  riesgos y alertas y factor clave de éxito por fase.

### Plantillas y fases parametrizables

Al crear una mejora o proyecto, un asistente de cuatro pasos (Plantilla → Fases → Columnas → Equipo) propone la
estructura según la plantilla, y todo se puede personalizar antes de crear:

| Plantilla | Fases | Columnas personalizadas | Columnas de gestión |
|---|---|---|:-:|
| **Mejora** | Las 6 del Modelo de Gestión de Implementaciones | — | ✔ |
| **Proyecto** | Inicio, Planificación, Ejecución, Seguimiento y control, Cierre | — | ✔ |
| **Seguimiento de actividades** | Una por mes (Enero … Diciembre) | Porcentaje | — |
| **En blanco** (tipo *Personalizado*) | Ninguna | — | — |

Las fases se renombran, describen, agregan, eliminan y **reordenan arrastrando** (o con flechas), tanto al crear como
después en el botón **Fases** (Responsable/Administrador). Eliminar una fase elimina sus tareas: el portal avisa cuántas
se perderán y pide confirmación. Con más de seis fases, la línea de fases de la claqueta se desplaza horizontalmente.

![Asistente de creación](docs/capturas/asistente-plantillas.png)

![Editar fases en el asistente](docs/capturas/asistente-fases.png)

### Columnas de gestión

Se activan por mejora/proyecto (en el asistente o en *Configurar columnas*) y agregan tres columnas a las tareas:

- **Avance real**: lo registra el equipo (0–100 %), en la tabla o en el panel de la tarea.
- **Avance esperado**: cuánto debería llevar la tarea hoy según sus fechas, contando días completos:
  `(hoy − inicio + 1) / (fin − inicio + 1)`. Es 0 % antes del inicio y 100 % desde la fecha de fin.
  Ej.: del 1 al 30 de noviembre, el 15 de noviembre → 50 %. Sin ambas fechas no se calcula.
- **Desviación**: `avance esperado − avance real`; si el resultado es negativo (vas adelantado) se muestra 0 %.
  Verde al día, ámbar hasta 10 %, magenta por encima.

Cada fase y cada mejora/proyecto muestran el **promedio** de los tres valores: el avance real promedia todas las tareas
(sin dato cuenta como 0 %), y el esperado y la desviación promedian las tareas que tienen fecha de inicio y de fin.

![Tareas con columnas de gestión](docs/capturas/tareas-gestion.png)

### Columnas personalizadas

Texto, Fecha, Duración, Lista desplegable, Check, Porcentaje, **Moneda** (dólares con 2 decimales),
**Número** (entero o con 1 a 4 decimales) y **Usuario** (lista desplegable con las personas del equipo).
Una columna de tipo Texto, Lista o Usuario se puede marcar como «Responsable» para los Próximos pasos.

### Filtros y orden de tareas

En *Gestión de tareas* (por fase o en «Todas»):

- Búsqueda por nombre (sin distinguir mayúsculas ni tildes), filtro por estado, **Solo vencidas**,
  y rangos de **fecha de inicio** y **fecha de fin**. Los filtros quedan en la URL y se conservan al cambiar de fase
  con la línea de botones.
- **Orden por cualquier columna** (básicas, personalizadas y de gestión) con clic en el encabezado o con «Ordenar por».
  Los vacíos van al final. Mientras hay un orden activo, el reordenamiento manual (arrastrar) se desactiva.
- En «Todas», la vista **Lista completa** muestra todas las tareas en una sola tabla con su fase, para ordenar entre fases.

![Filtros y lista completa](docs/capturas/tareas-filtros.png)

### Importar y exportar en Excel

En *Gestión de tareas*, el botón **Excel** de cada mejora o proyecto ofrece:

- **Exportar tareas** (cualquier rol con acceso): todas las tareas con sus columnas, incluidas *Avance esperado* y
  *Desviación* calculadas a la fecha de hoy, y una hoja *Resumen* con totales por fase.
- **Descargar plantilla** (Responsable o Administrador): un `.xlsx` generado al momento con las mismas columnas que la
  tabla de tareas y en el mismo orden (Tarea, Fase, Estado, Fecha inicio, Fecha fin, columnas personalizadas y, si
  aplica, Avance real). Las columnas calculadas no se incluyen. Trae una hoja de *Instrucciones* breve, encabezados
  obligatorios en magenta y listas desplegables y validaciones de Excel (fases, estados, listas, personas del equipo,
  Sí/No, fechas y rangos numéricos).
- **Importar tareas** (Responsable o Administrador): se sube el archivo, el servidor lo **valida** y muestra filas leídas,
  filas listas, los **errores** (fila, columna y motivo) y los **avisos** (redondeos, posibles duplicados, columnas
  desconocidas). Solo se puede confirmar si no hay errores, y la importación es **todo o nada** (una transacción).
  Solo agrega tareas: no modifica ni borra las existentes.

Validación por tipo: números enteros y decimales (redondeo con aviso, punto o coma decimal; «1.500» se rechaza por
ambiguo), moneda (acepta `$` y separadores en formato «1,234.56» o «1.234,56»), porcentaje (0–100 o celda con formato
%), duración ≥ 0, fechas (celda de fecha, `dd/mm/aaaa` o `aaaa-mm-dd`; fin no anterior al inicio), listas (por su
texto), check (Sí/No, X, Verdadero/Falso), usuario (miembro del equipo por nombre o usuario) y texto (máx. 4000).
Límites: 3 MB y 2000 filas por archivo. El archivo exportado también se puede volver a importar.

![Menú Excel](docs/capturas/excel-menu.png)

![Validación antes de importar](docs/capturas/excel-importar.png)

### Tarjetas de la vista principal

Cada tarjeta muestra el tipo (Mejora, Proyecto, Seguimiento de actividades o Personalizado), el estado, el equipo,
el avance general, una mini barra por fase, las **tareas vencidas** (fecha de fin pasada y no «Lista») y, si tiene las
columnas de gestión activas, sus **tres porcentajes**. La lista se puede filtrar por tipo y por estado.

![Lista de mejoras y proyectos](docs/capturas/lista-hd.png)

### Roles

El rol **global** lo asigna el Administrador y es el máximo que la persona puede tener en una mejora.
Dentro de cada mejora se elige un rol igual o menor.

| Permiso | Administrador | Responsable | Colaborador | Observador |
|---|:-:|:-:|:-:|:-:|
| Ver las mejoras donde está agregado | todas | ✔ | ✔ | ✔ |
| Crear mejoras (queda como Responsable) | ✔ | ✔ | — | — |
| Editar información general, equipo, eliminar la mejora | ✔ | ✔ | — | — |
| Crear, editar, reordenar y eliminar tareas (nombre, fechas, fase) | ✔ | ✔ | — | — |
| Configurar fases, columnas personalizadas y columnas de gestión | ✔ | ✔ | — | — |
| Cambiar estado, avance real y valores de columnas personalizadas | ✔ | ✔ | ✔ | — |
| Evidencia/avance y factor clave de éxito por fase, riesgos y alertas | ✔ | ✔ | ✔ | — |
| Administrar usuarios y asignar roles | ✔ | — | — | — |

Los permisos se validan en el **servidor** (la interfaz solo oculta lo que no corresponde).

## Desarrollo local

Requisitos: **Node.js 22.9 o superior** (ver `.nvmrc`). No necesitas instalar PostgreSQL.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

Abre http://localhost:5173. Sin `DATABASE_URL`, el servidor usa **PGlite** (PostgreSQL embebido) en `./data/pglite`,
con exactamente el mismo esquema que en Supabase. En el primer arranque se crea el usuario `admin`: su clave es
`ADMIN_CLAVE_INICIAL` o, si la dejaste vacía, una clave temporal que se imprime en la consola.

Opcional: `npm run seed:demo` crea usuarios y mejoras de ejemplo (imprime sus claves temporales).

| Comando | Qué hace |
|---|---|
| `npm run dev` | API (:3001) + interfaz con recarga en caliente (:5173) |
| `npm run build` | Compila la interfaz en `dist/` |
| `npm start` | Producción: un solo proceso sirve API e interfaz en `PORT` |
| `npm test` | Pruebas de la API (PGlite en memoria; con `TEST_DATABASE_URL` usa un PostgreSQL real) |
| `npm run typecheck` | Verificación de tipos |
| `npm run verificar` | Tipos + compilación + pruebas con PGlite. La CI además usa PostgreSQL 16 |

## Arquitectura

| Capa | Tecnología | Carpeta |
|---|---|---|
| Interfaz | React 19 + TypeScript + Tailwind CSS 4 + TanStack Query + dnd-kit | `src/` |
| API REST | Express 5 + validación zod, sesiones con cookie httpOnly | `server/` |
| Base de datos | PostgreSQL (Supabase, pooler en modo transacción) con `pg`; PGlite en desarrollo y pruebas | `server/db.ts` |
| Esquema | Migraciones SQL versionadas e idempotentes, al arrancar | `supabase/migrations/` |
| Producción | Vite estático + Express en una función de Vercel | `vercel.json`, `api/` |
| Compartido | Plantillas, roles, tipos, validaciones, reglas de negocio (gestión, vencidas) y generación de usuarios | `shared/` |

- El servidor aplica las migraciones pendientes al arrancar (registro en la tabla `mgi_migraciones`),
  también en Vercel, una vez por arranque en frío. Son idempotentes. El detalle del despliegue está en
  [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).
- La app **no usa Supabase Auth ni la API REST de Supabase**: Supabase aporta el PostgreSQL. Todas las tablas tienen
  RLS activado sin políticas y se revocan los permisos de `anon`/`authenticated`, de modo que la clave pública de
  Supabase no da acceso a los datos. Solo el servidor, con la cadena de conexión, puede leer y escribir.
- Las reglas derivadas (estado y fechas de fase, avance, avance esperado, desviación, vencidas, próximos pasos) viven en
  `shared/logic.ts` y se calculan siempre desde las tareas. La fecha de «hoy» es la del navegador (se envía a la API
  como `?hoy=AAAA-MM-DD` para las tarjetas), así coincide con la zona horaria de quien consulta. Cada mutación devuelve el detalle completo de la mejora, así la claqueta y las tareas se sincronizan al instante.

### Seguridad

- Contraseñas con **scrypt** (sal por usuario). Las claves temporales se muestran una sola vez.
- Sesión en cookie `httpOnly`, `SameSite=Lax` y `Secure` en producción (detrás del proxy de Vercel); en la base solo se guarda el hash SHA-256 del token.
  Expira tras `SESION_HORAS` sin uso. Cambiar o restablecer la clave, o desactivar al usuario, cierra sus otras sesiones.
- Protección CSRF: toda petición que modifica datos exige la cabecera `X-MGI: 1`.
- Límite de intentos de inicio de sesión y de registros por IP. Cabeceras de seguridad (CSP, `X-Frame-Options`, etc.).
- Siempre queda al menos un Administrador activo; nadie puede quitarse a sí mismo el rol de Administrador ni desactivarse.

### Modelo de datos

```
usuarios (usuario único, nombres, clave_hash, rol NULL = pendiente, activo, debe_cambiar_clave)
   └─< sesiones (token_hash, expira)
mejoras (tipo: mejora | proyecto | seguimiento | blanco, columnas_gestion)
   ├─< mejora_miembros (usuario_id, rol: responsable | colaborador | observador)
   ├─< fases (nombre, descripcion, orden, evidencia_avance, factor_clave_exito)
   │      └─< tareas (nombre, estado, fecha_inicio, fecha_fin, avance_real 0..100, orden)
   │              └─< valores (columna_id, valor)
   ├─< columnas (nombre, tipo, opciones jsonb, decimales, orden)
   └─< riesgos (descripcion, resuelto)
```

## API (resumen)

- Acceso: `POST /api/auth/login` · `POST /api/auth/registro` · `GET /api/auth/sesion` · `POST /api/auth/logout` · `POST /api/auth/cambiar-clave`
- Administración: `GET/POST /api/admin/usuarios` · `PATCH/DELETE /api/admin/usuarios/:id` · `POST /api/admin/usuarios/:id/restablecer-clave`
- Equipos: `GET /api/usuarios/opciones` · `PUT /api/mejoras/:id/miembros`
- Mejoras: `GET /api/mejoras?hoy=AAAA-MM-DD` · `POST /api/mejoras` (nombre, tipo, fases, columnas, columnas_gestion, miembros) · `GET/PATCH/DELETE /api/mejoras/:id`
- Fases: `PUT /api/mejoras/:id/fases` (estructura completa: renombrar, agregar, eliminar, reordenar) · `PATCH /api/mejoras/:id/fases/:faseId` · `PUT /api/mejoras/:id/fases/:faseId/orden`
- Tareas, columnas y riesgos: `POST/PATCH/DELETE /api/mejoras/:id/{tareas|columnas|riesgos}[/:sub]` · `PUT /api/mejoras/:id/columnas/orden`
- Excel: `GET /api/mejoras/:id/excel/plantilla` · `GET /api/mejoras/:id/excel/exportar?hoy=AAAA-MM-DD` · `POST /api/mejoras/:id/excel/importar` (`{ archivo: base64, confirmar }`: sin confirmar solo valida)
- Salud: `GET /api/salud`
