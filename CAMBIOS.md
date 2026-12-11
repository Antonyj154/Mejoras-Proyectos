# CAMBIOS — Importar y exportar tareas en Excel

Base: el zip publicado `Mejoras-Proyectos-main.zip`, copia exacta de producción con las adaptaciones para Vercel.
Se conserva la misma estructura de carpetas.

## 1. Cambios funcionales

En **Gestión de tareas** de cada mejora o proyecto hay un nuevo botón **Excel** con tres opciones:

| Opción | Quién la ve | Qué hace |
|---|---|---|
| **Exportar tareas** | Todos los roles con acceso a la mejora | Descarga un `.xlsx` con todas las tareas y sus columnas, incluidas *Avance esperado* y *Desviación* calculadas a hoy. Trae además una hoja *Resumen* con los totales y el detalle por fase. |
| **Descargar plantilla** | Responsable y Administrador | Genera en el momento la plantilla de esa mejora: mismas columnas que la tabla de tareas y en el mismo orden (Tarea, Fase, Estado, Fecha inicio, Fecha fin, columnas personalizadas y Avance real si aplica). *Avance esperado* y *Desviación* no se incluyen. |
| **Importar tareas** | Responsable y Administrador | Asistente: se sube el archivo, se valida y se muestra el resultado. Solo permite confirmar si no hay errores. |

**La plantilla incluye:**
- Una hoja *Instrucciones* breve: 6 pasos y una tabla Columna / Tipo / Qué escribir / Obligatoria.
- Los encabezados obligatorios en magenta.
- Listas desplegables de Excel para fases, estados, opciones de listas, personas del equipo y Sí/No.
- Validación de fechas y de rangos numéricos, y formato de moneda y decimales.

**Sistema de validación (en el servidor):**
- **Errores**, que impiden importar. Se muestran con fila, columna y motivo:
  - falta el nombre de la tarea;
  - fase inexistente;
  - estado no válido;
  - fecha inválida, o fin anterior al inicio;
  - número o moneda con texto;
  - porcentaje fuera de 0–100;
  - duración negativa;
  - opción de lista inexistente (se indican las opciones válidas);
  - persona que no es del equipo;
  - celda con error de Excel (`#DIV/0!`…);
  - falta una columna obligatoria;
  - más de 2000 filas o más de 3 MB;
  - archivo que no es `.xlsx`.
- **Avisos**, que no impiden importar:
  - redondeos (por ejemplo 12.4 en una columna entera);
  - tareas que ya existen en la fase o que se repiten en el archivo;
  - columnas desconocidas, que se ignoran;
  - columnas que faltan, que quedan vacías;
  - nombre completo de una persona asignado a su nombre visible.
- Números: se aceptan como celda numérica o como texto con punto o coma decimal, `$`, `%` y miles en formato «1,234.56» o «1.234,56». «1.500» se rechaza por ambiguo, para no guardar 1,5 cuando se quiso decir 1500.
- Fechas: se aceptan como celda de fecha, `dd/mm/aaaa`, `aaaa-mm-dd` o número de serie de Excel.

**Importación:**
- Es **todo o nada**: va en una sola transacción y vuelve a validar el archivo al confirmar.
- **Solo agrega** tareas al final de su fase. No modifica ni borra las existentes.
- El archivo exportado también se puede volver a importar: las columnas calculadas se ignoran.

## 2. Migraciones nuevas

**Ninguna.** Se usan las tablas existentes (`tareas`, `valores`). El esquema no cambia.

## 3. Variables de entorno nuevas

**Ninguna.**

## 4. Pasos manuales en Vercel / Supabase

**Ninguno.** El Excel se genera y se lee en memoria dentro de la misma función:
- no usa disco, `/tmp` ni servicios externos;
- no añade rutas fuera de Express ni archivos en `api/`.

El archivo viaja en base64 dentro del JSON. Con el máximo de 3 MB son unos 4 MB, por debajo del límite de 4,5 MB del cuerpo de una petición en Vercel.

## 5. Archivos

**Nuevos:**
- `server/excel.ts`: plantilla, exportación, lectura y validación.
- `src/api/excel.ts`: descarga y envío del archivo.
- `src/components/Excel.tsx`: menú y asistente de importación.
- `tests/excel.test.ts`.
- `docs/capturas/excel-*.png`.

**Modificados:**
- `server/app.ts`:
  - 3 rutas nuevas bajo `/api/mejoras/:id/excel/...`;
  - límite JSON de 5 MB solo para `/excel/importar`, válido en los dos caminos (cuerpo leído por Vercel y stream);
  - la respuesta 413 tiene ahora un mensaje claro.
- `server/repo.ts`: `importarTareas`, inserción masiva con `unnest`, sin sentencias con nombre ni `SET`.
- `shared/types.ts`, `shared/schemas.ts`, `shared/constants.ts`: tipos, esquema y `TAMANO_MAXIMO_EXCEL`.
- `src/pages/TareasPage.tsx`: botón Excel.
- `tests/ayuda.ts`: helper `descargar` para respuestas binarias.
- `README.md` y `docs/DESPLIEGUE.md`.
- `package.json`:
  - nueva dependencia de ejecución **`exceljs`** (JavaScript puro, sin binarios nativos), en `dependencies`;
  - `overrides` de `archiver`, `unzipper` y `uuid` para eliminar vulnerabilidades altas de sus dependencias antiguas;
  - `scripts.test` con `--test-concurrency=1`. Ahora hay dos archivos de prueba que usan la base de datos. En la CI, con `TEST_DATABASE_URL`, ambos comparten el mismo PostgreSQL y en paralelo se vaciaban las tablas mutuamente. Sin este cambio la CI fallaría.
  - `scripts.build` **no** cambia.
- `package-lock.json`: agrega los paquetes de `exceljs`. No cambia la versión de ningún paquete existente.

`npm audit --omit=dev`: 0 altas y 6 moderadas. Las 6 están en `glob`/`minimatch`, que usa `archiver` (una dependencia de `exceljs`) para buscar archivos en disco con patrones. `exceljs` no usa esa función, así que en esta app no son explotables.

**Archivos protegidos sin cambios:**
- `vercel.json`, `api/index.js`, `server/vercel.ts`;
- `scripts/empaquetar-api.mjs`, `scripts/probar-funcion-node.mjs`, `scripts/verificar-vercel.ts`;
- `supabase/migrations/*`, `.github/`, `.env.example`.

## 6. Checklist de la sección 6

1. ✅ `npm run verificar` pasa: tipos, build y **32 pruebas** (22 anteriores y 10 nuevas de Excel).
2. ✅ `npm run build` genera `dist/` y `server/handler.js`. Imprime «Función empaquetada en server/handler.js (2 migraciones, sin PGlite)». `exceljs` queda externo (`packages: 'external'`).
3. ✅ `node scripts/probar-funcion-node.mjs` pasa: «node + SQL en disco» y «node + SQL embebido». Se probó con PostgreSQL 16 y un rol sin superusuario. También pasan los pasos de la CI: `verificar-vercel.ts` dos veces con `NODE_ENV=production`, y `npm test` con `TEST_DATABASE_URL`.
4. ✅ Pruebas, incluida `tests/ruta.test.ts`. Las nuevas de Excel cubren:
   - plantilla con las mismas columnas y el mismo orden que la tabla, sin calculadas, con validaciones e instrucciones;
   - importación de enteros, decimales, moneda, porcentaje (número, texto y formato %), duración, fechas (celda, texto y número de serie), lista, check, usuario y texto;
   - errores por fila y columna, sin importar nada;
   - encabezados faltantes o desconocidos;
   - mejoras con una fase o sin fases;
   - exportación y reimportación;
   - permisos y CSRF.

   Además se probó el handler empaquetado por `/api?__ruta=mejoras/:id/excel/...` en los dos caminos del cuerpo: leído por Vercel (getter de `req.body`) y stream. Se usó un archivo de 2 MB con 1500 filas: validó, importó en unos 350 ms y exportó. También hubo una prueba E2E en el navegador con la CSP activa y sin errores en consola.
5. ✅ Rutas nuevas dentro de Express bajo `/api`:
   - `GET /api/mejoras/:id/excel/plantilla`: Responsable o Administrador;
   - `GET /api/mejoras/:id/excel/exportar?hoy=`: cualquier miembro;
   - `POST /api/mejoras/:id/excel/importar`: exige `X-MGI`, sesión y rol Responsable o Administrador.
6. ✅ Sin cambios de esquema, así que no hay migraciones nuevas.
7. ✅ Archivos protegidos sin cambios.
8. ✅ Sin binarios nativos. `exceljs` está en `dependencies`.
9. ✅ El zip no incluye secretos, `.env`, `data/`, `dist/`, `node_modules/` ni `server/handler.js`.
10. ✅ README y DESPLIEGUE actualizados (sección Excel, API y comprobación). El despliegue no cambia.
