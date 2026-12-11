/**
 * Importar / exportar Excel por mejora o proyecto: plantilla, validación por tipo de columna,
 * importación todo-o-nada, permisos y exportación.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import ExcelJS from 'exceljs';
import { aFechaISO, textoANumero } from '../server/excel';
import { cliente, iniciarServidor } from './ayuda';

let srv: Awaited<ReturnType<typeof iniciarServidor>>;
before(async () => (srv = await iniciarServidor()));
after(async () => srv.cerrar());

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function leer(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}
const encabezados = (ws: ExcelJS.Worksheet) => (ws.getRow(1).values as unknown[]).slice(1).map((v) => String(v ?? ''));
const base64 = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');

/** Escribe filas en la hoja «Tareas» de la plantilla, por nombre de columna. */
function escribir(ws: ExcelJS.Worksheet, filas: Record<string, ExcelJS.CellValue | { v: ExcelJS.CellValue; fmt: string }>[]) {
  const cols = encabezados(ws);
  filas.forEach((f, i) => {
    for (const [k, valor] of Object.entries(f)) {
      const j = cols.indexOf(k);
      assert.ok(j >= 0, `columna ${k} no está en la plantilla`);
      const cell = ws.getCell(i + 2, j + 1);
      if (valor && typeof valor === 'object' && 'fmt' in valor) {
        cell.value = valor.v;
        cell.numFmt = valor.fmt;
      } else cell.value = valor as ExcelJS.CellValue;
    }
  });
}

describe('Lectura de números y fechas escritos a mano', () => {
  test('números con distintos separadores y símbolos', () => {
    assert.equal(textoANumero('1250.50'), 1250.5);
    assert.equal(textoANumero('1250,50'), 1250.5);
    assert.equal(textoANumero('$ 1,234.56'), 1234.56);
    assert.equal(textoANumero('1.234,56'), 1234.56);
    assert.equal(textoANumero('1.234.567'), 1234567);
    assert.equal(textoANumero('45%'), 45);
    assert.equal(textoANumero('-12'), -12);
    assert.equal(textoANumero('0.500'), 0.5);
    assert.ok(Number.isNaN(textoANumero('1.500')), 'ambiguo: no se adivina');
    assert.ok(Number.isNaN(textoANumero('1,500')), 'ambiguo: no se adivina');
    assert.ok(Number.isNaN(textoANumero('doce')));
  });
  test('fechas: Date, número de serie de Excel y texto', () => {
    assert.equal(aFechaISO(new Date(Date.UTC(2027, 2, 15))), '2027-03-15');
    assert.equal(aFechaISO(46461), '2027-03-15');
    assert.equal(aFechaISO('15/03/2027'), '2027-03-15');
    assert.equal(aFechaISO('2027-03-15'), '2027-03-15');
    assert.equal(aFechaISO('5-3-27'), '2027-03-05');
    assert.equal(aFechaISO('31/02/2027'), null);
    assert.equal(aFechaISO('mañana'), null);
  });
});

describe('Excel por mejora o proyecto', () => {
  const c: Record<string, ReturnType<typeof cliente>> = {};
  let m = '';
  let d: any;
  const col = (nombre: string) => d.columnas.find((x: any) => x.nombre === nombre);
  const fase = (nombre: string) => d.fases.find((f: any) => f.nombre === nombre);
  const tarea = (nombre: string) => d.fases.flatMap((f: any) => f.tareas).find((t: any) => t.nombre === nombre);
  const contar = async () => Number((await srv.db.query<{ n: number }>('select count(*)::int n from tareas t join fases f on f.id = t.fase_id where f.mejora_id = $1', [d.mejora.id]))[0].n);

  test('preparación: proyecto con columnas de todos los tipos y un equipo', async () => {
    c.admin = cliente(srv.base);
    await c.admin.entrar('admin', 'Admin12345', 'AdminNueva9');
    const crear = async (n: string, a: string, rol: string) => {
      const r = await c.admin.post('/admin/usuarios', { primer_nombre: n, segundo_nombre: '', primer_apellido: a, segundo_apellido: 'Excel', rol });
      assert.equal(r.s, 201, JSON.stringify(r.j));
      return r.j;
    };
    const colab = await crear('Carla', 'Cruz', 'colaborador');
    const obs = await crear('Omar', 'Ortiz', 'observador');
    const ajeno = await crear('Ana', 'Ajena', 'responsable');
    for (const [k, u] of [['colab', colab], ['obs', obs], ['ajeno', ajeno]] as const) {
      c[k] = cliente(srv.base);
      await c[k].entrar(u.usuario, u.clave_temporal);
    }
    const ids = Object.fromEntries(
      (await srv.db.query<{ id: number; usuario: string }>('select id, usuario from usuarios')).map((u) => [u.usuario, u.id]),
    );
    const r = await c.admin.post('/mejoras', {
      nombre: 'Importación Excel',
      tipo: 'mejora',
      columnas: [
        { nombre: 'Cantidad', tipo: 'numero', decimales: 0 },
        { nombre: 'Peso kg', tipo: 'numero', decimales: 2 },
        { nombre: 'Costo', tipo: 'moneda' },
        { nombre: 'Avance proveedor', tipo: 'porcentaje' },
        { nombre: 'Duración', tipo: 'duracion' },
        { nombre: 'Entrega', tipo: 'fecha' },
        { nombre: 'Prioridad', tipo: 'lista', opciones: [{ id: 'n1', label: 'Alta' }, { id: 'n2', label: 'Baja' }] },
        { nombre: 'Aprobado', tipo: 'check' },
        { nombre: 'Responsable', tipo: 'usuario' },
        { nombre: 'Notas', tipo: 'texto' },
      ],
      miembros: [
        { usuario_id: ids[colab.usuario], rol: 'colaborador' },
        { usuario_id: ids[obs.usuario], rol: 'observador' },
      ],
    });
    assert.equal(r.s, 201, JSON.stringify(r.j));
    d = r.j;
    m = `/mejoras/${d.mejora.id}`;
    assert.equal(d.mejora.columnas_gestion, true);
    // Una tarea existente para comprobar el aviso de duplicados.
    d = (await c.admin.post(`${m}/tareas`, { nombre: 'Levantar procesos', fase_id: d.fases[0].id })).j;
  });

  test('la plantilla tiene las columnas de la tabla de tareas, en el mismo orden, sin las calculadas', async () => {
    const r = await c.admin.descargar(`${m}/excel/plantilla`);
    assert.equal(r.s, 200);
    assert.equal(r.tipo, XLSX);
    assert.match(r.disposicion, /attachment; filename="Plantilla tareas - Importacion Excel\.xlsx"; filename\*=UTF-8''/);
    const wb = await leer(r.buf);
    assert.deepEqual(wb.worksheets.map((w) => [w.name, w.state]), [['Instrucciones', 'visible'], ['Tareas', 'visible'], ['Listas', 'hidden']]);
    const ws = wb.getWorksheet('Tareas')!;
    assert.deepEqual(encabezados(ws), [
      'Tarea', 'Fase', 'Estado', 'Fecha inicio', 'Fecha fin',
      'Cantidad', 'Peso kg', 'Costo', 'Avance proveedor', 'Duración', 'Entrega', 'Prioridad', 'Aprobado', 'Responsable', 'Notas',
      'Avance real',
    ]);
    assert.ok(!encabezados(ws).includes('Avance esperado') && !encabezados(ws).includes('Desviación'));
    assert.equal(ws.rowCount, 1, 'la plantilla viene sin filas de datos');
    // Validaciones de datos: listas desplegables y rangos numéricos.
    const v = (ws as any).dataValidations.model as Record<string, ExcelJS.DataValidation>;
    const tipos = Object.values(v).map((x) => x.type);
    assert.ok(tipos.includes('list') && tipos.includes('decimal') && tipos.includes('date'));
    const listas = wb.getWorksheet('Listas')!;
    const valoresListas = listas.getSheetValues().flat().filter(Boolean).map(String);
    for (const esperado of ['Objetivo y valor', 'En curso', 'Alta', 'Baja', 'Sí', 'No']) assert.ok(valoresListas.includes(esperado), esperado);
    // Instrucciones breves, con la tabla de columnas.
    const inst = wb.getWorksheet('Instrucciones')!;
    const texto = inst.getSheetValues().flat().filter(Boolean).map(String).join('\n');
    assert.match(texto, /Plantilla para importar tareas/);
    assert.match(texto, /Avance esperado y Desviación se calculan solos/);
    assert.ok(inst.rowCount < 40, 'instrucciones cortas');
  });

  test('importa enteros, decimales, moneda, porcentaje, fechas, listas, check y usuarios', async () => {
    const wb = await leer((await c.admin.descargar(`${m}/excel/plantilla`)).buf);
    const ws = wb.getWorksheet('Tareas')!;
    const f1 = d.fases[0].nombre;
    const f2 = d.fases[1].nombre;
    escribir(ws, [
      {
        // Valores numéricos «nativos» de Excel.
        Tarea: 'Números nativos', Fase: f1, Estado: 'En curso',
        'Fecha inicio': new Date(Date.UTC(2027, 0, 10)), 'Fecha fin': new Date(Date.UTC(2027, 1, 20)),
        Cantidad: 12, 'Peso kg': 3.75, Costo: 1250.5, 'Avance proveedor': 40, Duración: 7.5,
        Entrega: new Date(Date.UTC(2027, 2, 1)), Prioridad: 'Alta', Aprobado: 'Sí', Responsable: 'Carla Cruz Excel', Notas: 'Primera',
        'Avance real': 30,
      },
      {
        // Lo mismo escrito como texto, con separadores y símbolos.
        Tarea: 'Números como texto', Fase: '2', Estado: 'lista',
        'Fecha inicio': '01/03/2027', 'Fecha fin': '2027-03-31',
        Cantidad: '1500', 'Peso kg': '2,5', Costo: '$ 1,234.56', 'Avance proveedor': '75%', Duración: '10 días',
        Entrega: '15/04/2027', Prioridad: 'baja', Aprobado: 'no', Responsable: 'administrador general', Notas: '  con espacios  ',
        'Avance real': '100',
      },
      {
        // Porcentaje con formato % (0,45 → 45), fecha como número de serie, redondeos con aviso.
        Tarea: 'Formatos y redondeos', Fase: f2,
        'Fecha inicio': 46461,
        Cantidad: 2.6, 'Peso kg': 1.234, Costo: 99.999, 'Avance proveedor': { v: 0.455, fmt: '0.0%' },
        Aprobado: 'x', 'Avance real': 33.4,
      },
      // Fila vacía en medio: se ignora.
      {},
      { Tarea: 'Levantar procesos', Fase: f1 },
      { Tarea: 'Solo nombre', Fase: f1 },
    ]);
    const archivo = await base64(wb);
    const val = await c.admin.post(`${m}/excel/importar`, { archivo });
    assert.equal(val.s, 200, JSON.stringify(val.j));
    assert.deepEqual(val.j.errores, []);
    assert.equal(val.j.total, 5);
    assert.equal(val.j.validas, 5);
    assert.deepEqual(val.j.por_fase, [{ fase: f1, tareas: 3 }, { fase: f2, tareas: 2 }]);
    const avisos = val.j.avisos.map((a: any) => `${a.fila}|${a.columna}`);
    for (const a of ['2|Responsable', '4|Cantidad', '4|Peso kg', '4|Costo', '4|Avance proveedor', '4|Avance real', '6|Tarea']) assert.ok(avisos.includes(a), `aviso ${a}: ${JSON.stringify(val.j.avisos)}`);
    assert.equal(await contar(), 1, 'validar no guarda nada');

    const imp = await c.admin.post(`${m}/excel/importar`, { archivo, confirmar: true });
    assert.equal(imp.s, 200, JSON.stringify(imp.j));
    assert.equal(imp.j.importadas, 5);
    d = imp.j.detalle;
    assert.equal(await contar(), 6);

    const yo = (await c.admin.get('/auth/sesion')).j.usuario.id;
    const carla = d.miembros.find((p: any) => p.nombre.startsWith('Carla')).usuario_id;
    const opcion = (l: string) => col('Prioridad').opciones.find((o: any) => o.label === l).id;
    const val1 = (t: any) => Object.fromEntries(d.columnas.map((cc: any) => [cc.nombre, t.valores[cc.id]]));
    const t1 = tarea('Números nativos');
    assert.deepEqual([t1.estado, t1.fecha_inicio, t1.fecha_fin, t1.avance_real], ['en_curso', '2027-01-10', '2027-02-20', 30]);
    assert.deepEqual(val1(t1), {
      Cantidad: 12, 'Peso kg': 3.75, Costo: 1250.5, 'Avance proveedor': 40, Duración: 7.5, Entrega: '2027-03-01',
      Prioridad: opcion('Alta'), Aprobado: true, Responsable: carla, Notas: 'Primera',
    });
    const t2 = tarea('Números como texto');
    assert.equal(t2.fase_id, d.fases[1].id, 'fase por número');
    assert.deepEqual([t2.estado, t2.fecha_inicio, t2.fecha_fin, t2.avance_real], ['lista', '2027-03-01', '2027-03-31', 100]);
    assert.deepEqual(val1(t2), {
      Cantidad: 1500, 'Peso kg': 2.5, Costo: 1234.56, 'Avance proveedor': 75, Duración: 10, Entrega: '2027-04-15',
      Prioridad: opcion('Baja'), Aprobado: false, Responsable: yo, Notas: 'con espacios',
    });
    const t3 = tarea('Formatos y redondeos');
    assert.deepEqual([t3.estado, t3.fecha_inicio, t3.fecha_fin, t3.avance_real], ['pendiente', '2027-03-15', null, 33]);
    assert.deepEqual(val1(t3), {
      Cantidad: 3, 'Peso kg': 1.23, Costo: 100, 'Avance proveedor': 46, Duración: null, Entrega: null,
      Prioridad: null, Aprobado: true, Responsable: null, Notas: null,
    });
    // Las tareas se agregan al final de su fase, en el orden del archivo.
    assert.deepEqual(fase(f1).tareas.map((t: any) => t.nombre), ['Levantar procesos', 'Números nativos', 'Levantar procesos', 'Solo nombre']);
  });

  test('un archivo con errores muestra fila, columna y motivo, y no importa nada', async () => {
    const wb = await leer((await c.admin.descargar(`${m}/excel/plantilla`)).buf);
    const ws = wb.getWorksheet('Tareas')!;
    const f1 = d.fases[0].nombre;
    escribir(ws, [
      { Tarea: 'Correcta', Fase: f1, Cantidad: 5 },
      { Tarea: 'Texto en número', Fase: f1, Cantidad: 'doce', Costo: 'mucho', 'Peso kg': '1.500' },
      { Tarea: 'Fuera de rango', Fase: f1, 'Avance proveedor': 150, 'Avance real': -5, Duración: -1 },
      { Tarea: 'Fechas al revés', Fase: f1, 'Fecha inicio': '20/05/2027', 'Fecha fin': '10/05/2027', Entrega: '31/02/2027' },
      { Tarea: 'Catálogos', Fase: 'Fase inventada', Estado: 'Pausado', Prioridad: 'Media', Aprobado: 'quizá', Responsable: 'Ana Ajena' },
      { Fase: f1, Notas: 'sin nombre' },
      { Tarea: 'Error de Excel', Fase: f1, Costo: { error: '#DIV/0!' } as ExcelJS.CellErrorValue },
      { Tarea: 'x'.repeat(201), Fase: f1 },
    ]);
    const archivo = await base64(wb);
    const val = await c.admin.post(`${m}/excel/importar`, { archivo });
    assert.equal(val.s, 200);
    assert.equal(val.j.total, 8);
    assert.equal(val.j.validas, 1);
    const errores = val.j.errores.map((e: any) => `${e.fila}|${e.columna}`);
    for (const e of [
      '3|Cantidad', '3|Costo', '3|Peso kg',
      '4|Avance proveedor', '4|Avance real', '4|Duración',
      '5|Fecha fin', '5|Entrega',
      '6|Fase', '6|Estado', '6|Prioridad', '6|Aprobado', '6|Responsable',
      '7|Tarea', '8|Costo', '9|Tarea',
    ])
      assert.ok(errores.includes(e), `error ${e}: ${JSON.stringify(val.j.errores)}`);
    assert.match(val.j.errores.find((e: any) => e.columna === 'Prioridad').mensaje, /Opciones: Alta, Baja/);
    assert.match(val.j.errores.find((e: any) => e.columna === 'Responsable').mensaje, /no pertenece al equipo/);
    const antes = await contar();
    const imp = await c.admin.post(`${m}/excel/importar`, { archivo, confirmar: true });
    assert.equal(imp.s, 400);
    assert.match(imp.j.error, /errores/);
    assert.equal(await contar(), antes, 'todo o nada: no se importó la fila correcta');
  });

  test('encabezados: falta Tarea → error; columnas desconocidas o faltantes → aviso; calculadas se ignoran', async () => {
    const libro = async (cols: string[], fila: unknown[]) => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Tareas');
      ws.addRow(cols);
      ws.addRow(fila);
      return base64(wb);
    };
    let r = await c.admin.post(`${m}/excel/importar`, { archivo: await libro(['Nombre', 'Fase'], ['A', d.fases[0].nombre]) });
    assert.equal(r.s, 400);
    assert.match(r.j.error, /columna «Tarea»/);
    r = await c.admin.post(`${m}/excel/importar`, { archivo: await libro(['Fase', 'Tarea'], [d.fases[0].nombre, 'A']) });
    assert.equal(r.s, 200);
    assert.deepEqual(r.j.errores, []);
    r = await c.admin.post(`${m}/excel/importar`, { archivo: await libro(['Tarea', 'Estado'], ['A', 'Listo']) });
    assert.ok(r.j.errores.some((e: any) => e.columna === 'Fase' && /obligatoria/.test(e.mensaje)), 'con varias fases, Fase es obligatoria');
    r = await c.admin.post(`${m}/excel/importar`, {
      archivo: await libro(['Tarea', 'Fase', 'Columna rara', 'Avance esperado', 'Desviación'], ['A', d.fases[0].nombre, 'x', 50, 10]),
    });
    assert.deepEqual(r.j.errores, []);
    const columnasAviso = r.j.avisos.map((a: any) => a.columna);
    assert.ok(columnasAviso.includes('Columna rara'));
    assert.ok(columnasAviso.includes('Costo'), 'avisa de las columnas que faltan');
    assert.ok(!columnasAviso.includes('Avance esperado') && !columnasAviso.includes('Desviación'));
    // Archivos que no son .xlsx o vacíos.
    r = await c.admin.post(`${m}/excel/importar`, { archivo: Buffer.from('a;b;c\n1;2;3').toString('base64') });
    assert.equal(r.s, 400);
    assert.match(r.j.error, /\.xlsx/);
    assert.equal((await c.admin.post(`${m}/excel/importar`, { archivo: '' })).s, 400);
    r = await c.admin.post(`${m}/excel/importar`, { archivo: await libro(['Tarea', 'Fase'], []) });
    assert.match(r.j.errores[0].mensaje, /no tiene filas/);
    // Más de 3 MB.
    const grande = await c.admin.post(`${m}/excel/importar`, { archivo: 'A'.repeat(4_300_000) });
    assert.equal(grande.s, 400);
    assert.match(grande.j.error, /3 MB/);
  });

  test('una mejora con una sola fase no exige la columna Fase', async () => {
    const r = await c.admin.post('/mejoras', { nombre: 'Una fase', tipo: 'blanco', fases: [{ nombre: 'Única' }] });
    const m2 = `/mejoras/${r.j.mejora.id}`;
    const wb = await leer((await c.admin.descargar(`${m2}/excel/plantilla`)).buf);
    assert.deepEqual(encabezados(wb.getWorksheet('Tareas')!), ['Tarea', 'Fase', 'Estado', 'Fecha inicio', 'Fecha fin']);
    escribir(wb.getWorksheet('Tareas')!, [{ Tarea: 'Sin fase' }]);
    const imp = await c.admin.post(`${m2}/excel/importar`, { archivo: await base64(wb), confirmar: true });
    assert.equal(imp.s, 200, JSON.stringify(imp.j));
    assert.equal(imp.j.detalle.fases[0].tareas[0].nombre, 'Sin fase');
    // Sin fases: no se puede importar y la plantilla lo advierte.
    const vacia = (await c.admin.post('/mejoras', { nombre: 'Sin fases', tipo: 'blanco' })).j;
    const p = await leer((await c.admin.descargar(`/mejoras/${vacia.mejora.id}/excel/plantilla`)).buf);
    assert.match(p.getWorksheet('Instrucciones')!.getSheetValues().flat().filter(Boolean).map(String).join(' '), /aún no tiene fases/);
    const sin = await c.admin.post(`/mejoras/${vacia.mejora.id}/excel/importar`, { archivo: await base64(wb) });
    assert.match(sin.j.errores[0].mensaje, /no tiene fases/);
  });

  test('exportación: todas las columnas (con las calculadas) y se puede volver a importar', async () => {
    const r = await c.obs.descargar(`${m}/excel/exportar?hoy=2027-02-01`);
    assert.equal(r.s, 200, 'el observador puede exportar');
    assert.equal(r.tipo, XLSX);
    assert.match(r.disposicion, /Importacion Excel - tareas 2027-02-01\.xlsx/);
    const wb = await leer(r.buf);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ['Tareas', 'Resumen']);
    const ws = wb.getWorksheet('Tareas')!;
    const cols = encabezados(ws);
    assert.deepEqual(cols.slice(-3), ['Avance real', 'Avance esperado', 'Desviación']);
    const fila = ws.getRows(2, ws.rowCount - 1)!.find((f) => f.getCell(1).value === 'Números nativos')!;
    const v = (nombre: string) => fila.getCell(cols.indexOf(nombre) + 1).value;
    assert.equal(v('Cantidad'), 12);
    assert.equal(v('Costo'), 1250.5);
    assert.equal(v('Prioridad'), 'Alta');
    assert.equal(v('Aprobado'), 'Sí');
    assert.match(String(v('Responsable')), /Carla/);
    assert.equal(v('Estado'), 'En curso');
    assert.equal((v('Fecha inicio') as Date).toISOString().slice(0, 10), '2027-01-10');
    // 10 ene → 20 feb (42 días), hoy 1 feb (día 23): 55 % esperado; real 30 → desviación 25.
    assert.equal(v('Avance esperado'), 55);
    assert.equal(v('Desviación'), 25);
    assert.equal(wb.getWorksheet('Tareas')!.rowCount - 1, await contar());
    // El archivo exportado sirve como plantilla: las calculadas se ignoran y todo valida.
    const val = await c.admin.post(`${m}/excel/importar`, { archivo: r.buf.toString('base64') });
    assert.deepEqual(val.j.errores, []);
    assert.equal(val.j.validas, await contar());
  });

  test('permisos: colaborador y observador no importan ni descargan la plantilla; ajenos no ven nada', async () => {
    const archivo = await base64(await leer((await c.admin.descargar(`${m}/excel/plantilla`)).buf));
    for (const k of ['colab', 'obs']) {
      assert.equal((await c[k].descargar(`${m}/excel/plantilla`)).s, 403, k);
      assert.equal((await c[k].post(`${m}/excel/importar`, { archivo })).s, 403, k);
    }
    assert.equal((await c.colab.descargar(`${m}/excel/exportar`)).s, 200);
    assert.equal((await c.ajeno.descargar(`${m}/excel/exportar`)).s, 404);
    assert.equal((await cliente(srv.base).descargar(`${m}/excel/exportar`)).s, 401);
    const sinCsrf = await c.admin.llamar('POST', `${m}/excel/importar`, { archivo }, true);
    assert.equal(sinCsrf.s, 403, 'la importación exige la cabecera X-MGI');
  });
});
