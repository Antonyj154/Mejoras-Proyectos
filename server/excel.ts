/**
 * Importación y exportación de tareas en Excel (.xlsx), por mejora o proyecto.
 *
 * - La plantilla tiene las mismas columnas y en el mismo orden que la tabla de tareas
 *   (vista «Lista completa»): Tarea, Fase, Estado, Fecha inicio, Fecha fin, columnas
 *   personalizadas y, si están activas, «Avance real». Las columnas calculadas (Avance
 *   esperado y Desviación) no se incluyen porque se calculan solas.
 * - La exportación agrega esas columnas calculadas al final y una hoja «Resumen».
 * - La importación solo AGREGA tareas nuevas. Primero se valida todo el archivo; si hay un
 *   solo error no se importa nada.
 *
 * Todo ocurre en memoria (sin archivos temporales), apto para la función de Vercel.
 */
import ExcelJS from 'exceljs';
import { ESTADOS_TAREA, LIMITES, TIPOS_COLUMNA, TIPOS_MEJORA, label, type EstadoTarea } from '../shared/constants';
import { avanceEsperado, desviacion, estadoFase, estaVencida, metricasGestion, progreso } from '../shared/logic';
import type { Columna, MejoraDetalle, ProblemaImportacion, ResultadoImportacion, ValorColumna } from '../shared/types';

/** exceljs implementa `worksheet.dataValidations`, pero sus tipos no lo declaran. */
const validaciones = (ws: ExcelJS.Worksheet) =>
  (ws as unknown as { dataValidations: { add(rango: string, v: ExcelJS.DataValidation): void } }).dataValidations;

/* ───────────────────────── Columnas de la hoja ───────────────────────── */

type ClaveBase = 'tarea' | 'fase' | 'estado' | 'fecha_inicio' | 'fecha_fin' | 'avance_real' | 'avance_esperado' | 'desviacion';

export interface ColumnaExcel {
  /** 'tarea', 'fase', … o `c<id>` para una columna personalizada. */
  clave: ClaveBase | `c${number}`;
  titulo: string;
  columna?: Columna;
  obligatoria: boolean;
  calculada: boolean;
  ancho: number;
  /** Qué escribir (instrucciones y nota del encabezado). */
  ayuda: string;
  /** Nombre del tipo para la hoja de instrucciones. */
  tipo: string;
}

/** Máximo de filas que se aceptan en una importación y filas con listas desplegables en la plantilla. */
export const MAX_FILAS_IMPORTACION = 2000;
const FILAS_CON_VALIDACION = 1000;
const MAX_PROBLEMAS = 300;

const ayudaTipo = (c: Columna): string => {
  switch (c.tipo) {
    case 'texto':
      return 'Texto libre (máx. 4000 caracteres).';
    case 'fecha':
      return 'Fecha día/mes/año, por ejemplo 15/03/2027.';
    case 'duracion':
      return 'Número de días, mayor o igual a 0. Ej.: 5 o 2.5';
    case 'porcentaje':
      return 'Número del 0 al 100 (sin el signo %).';
    case 'check':
      return 'Sí o No (vacío = No).';
    case 'lista':
      return `Elige de la lista: ${c.opciones.map((o) => o.label).join(', ')}.`;
    case 'moneda':
      return 'Valor en dólares, sin separador de miles. Ej.: 1250.50';
    case 'numero':
      return c.decimales ? `Número con hasta ${c.decimales} decimales. Ej.: ${(1234.5).toFixed(c.decimales)}` : 'Número entero. Ej.: 12';
    case 'usuario':
      return 'Elige una persona del equipo de la lista.';
  }
};

export function columnasExcel(d: MejoraDetalle, conCalculadas: boolean): ColumnaExcel[] {
  const variasFases = d.fases.length > 1;
  const cols: ColumnaExcel[] = [
    { clave: 'tarea', titulo: 'Tarea', obligatoria: true, calculada: false, ancho: 44, tipo: 'Texto', ayuda: `Nombre de la tarea (obligatorio, máx. ${LIMITES.nombre} caracteres).` },
    {
      clave: 'fase',
      titulo: 'Fase',
      obligatoria: variasFases,
      calculada: false,
      ancho: 28,
      tipo: 'Lista',
      ayuda: variasFases ? 'Elige la fase de la lista (obligatorio).' : 'Elige la fase de la lista. Si se deja vacía, va a la única fase.',
    },
    { clave: 'estado', titulo: 'Estado', obligatoria: false, calculada: false, ancho: 14, tipo: 'Lista', ayuda: `${ESTADOS_TAREA.map((e) => e.label).join(', ')}. Vacío = Pendiente.` },
    { clave: 'fecha_inicio', titulo: 'Fecha inicio', obligatoria: false, calculada: false, ancho: 14, tipo: 'Fecha', ayuda: 'Fecha día/mes/año, por ejemplo 01/03/2027.' },
    { clave: 'fecha_fin', titulo: 'Fecha fin', obligatoria: false, calculada: false, ancho: 14, tipo: 'Fecha', ayuda: 'Fecha día/mes/año. No puede ser anterior a la fecha de inicio.' },
    ...d.columnas.map(
      (c): ColumnaExcel => ({
        clave: `c${c.id}`,
        titulo: c.nombre,
        columna: c,
        obligatoria: false,
        calculada: false,
        ancho: Math.min(40, Math.max(14, c.nombre.length + 4, c.tipo === 'texto' ? 30 : 0, c.tipo === 'usuario' ? 26 : 0)),
        tipo: label(TIPOS_COLUMNA, c.tipo),
        ayuda: ayudaTipo(c),
      }),
    ),
  ];
  if (d.mejora.columnas_gestion) {
    cols.push({ clave: 'avance_real', titulo: 'Avance real', obligatoria: false, calculada: false, ancho: 14, tipo: 'Porcentaje', ayuda: 'Número del 0 al 100 (sin el signo %).' });
    if (conCalculadas) {
      cols.push(
        { clave: 'avance_esperado', titulo: 'Avance esperado', obligatoria: false, calculada: true, ancho: 17, tipo: 'Calculada', ayuda: 'Se calcula con las fechas de la tarea.' },
        { clave: 'desviacion', titulo: 'Desviación', obligatoria: false, calculada: true, ancho: 13, tipo: 'Calculada', ayuda: 'Avance esperado menos avance real (mínimo 0).' },
      );
    }
  }
  return cols;
}

/* ───────────────────────── Utilidades ───────────────────────── */

const COLOR = { obligatoria: 'FFE81767', normal: 'FF102B63', gestion: 'FF2C5DA8', calculada: 'FF94A3B8', texto: 'FFFFFFFF' };
/** Sin tildes, minúsculas y espacios simples: «Fecha  Inicio» = «fecha inicio». */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const letra = (n: number) => {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const aFechaExcel = (iso: string | null) => {
  if (!iso) return null;
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
const formatoNumero = (c: Columna) =>
  c.tipo === 'moneda' ? '"$"#,##0.00' : c.tipo === 'numero' ? (c.decimales ? `0.${'0'.repeat(c.decimales)}` : '0') : c.tipo === 'fecha' ? 'dd/mm/yyyy' : undefined;

/** Etiquetas de las personas del equipo; si dos se llaman igual, se agrega su usuario. */
function etiquetasEquipo(d: MejoraDetalle) {
  const cuenta = new Map<string, number>();
  for (const m of d.miembros) cuenta.set(normalizar(m.nombre), (cuenta.get(normalizar(m.nombre)) ?? 0) + 1);
  return d.miembros.map((m) => ({ id: m.usuario_id, usuario: m.usuario, nombre: m.nombre, etiqueta: (cuenta.get(normalizar(m.nombre)) ?? 0) > 1 ? `${m.nombre} (${m.usuario})` : m.nombre }));
}

function libro() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Gestión de Mejoras y Proyectos';
  wb.created = new Date();
  return wb;
}

function estiloEncabezado(ws: ExcelJS.Worksheet, cols: ColumnaExcel[]) {
  const fila = ws.getRow(1);
  fila.height = 30;
  cols.forEach((c, i) => {
    const celda = fila.getCell(i + 1);
    celda.value = c.titulo;
    const color = c.calculada ? COLOR.calculada : c.obligatoria ? COLOR.obligatoria : c.clave === 'avance_real' ? COLOR.gestion : COLOR.normal;
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    celda.font = { bold: true, color: { argb: COLOR.texto } };
    celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    celda.note = `${c.obligatoria ? 'Obligatoria. ' : ''}${c.ayuda}`;
    ws.getColumn(i + 1).width = c.ancho;
  });
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 1, activeCell: 'A2' }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
}

/* ───────────────────────── Plantilla ───────────────────────── */

export async function generarPlantilla(d: MejoraDetalle): Promise<Buffer> {
  const wb = libro();
  const cols = columnasExcel(d, false);
  const instrucciones = wb.addWorksheet('Instrucciones', { properties: { tabColor: { argb: COLOR.obligatoria } } });
  const ws = wb.addWorksheet('Tareas', { properties: { tabColor: { argb: COLOR.normal } } });
  const listas = wb.addWorksheet('Listas', { state: 'hidden' });

  estiloEncabezado(ws, cols);
  const ultima = FILAS_CON_VALIDACION + 1;
  const rango = (i: number) => `${letra(i + 1)}2:${letra(i + 1)}${ultima}`;

  // Valores de las listas desplegables en una hoja oculta (sin el límite de 255 caracteres).
  let colLista = 0;
  const lista = (titulo: string, valores: string[]) => {
    colLista++;
    const l = letra(colLista);
    listas.getCell(`${l}1`).value = titulo;
    valores.forEach((v, i) => (listas.getCell(`${l}${i + 2}`).value = v));
    return `Listas!$${l}$2:$${l}$${valores.length + 1}`;
  };
  const conLista = (i: number, formula: string, titulo: string) =>
    validaciones(ws).add(rango(i), {
      type: 'list',
      allowBlank: true,
      formulae: [formula],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: titulo,
      error: 'Elige un valor de la lista desplegable.',
    });
  const conNumero = (i: number, tipo: 'whole' | 'decimal', min: number, max: number, titulo: string, mensaje: string) =>
    validaciones(ws).add(rango(i), {
      type: tipo,
      operator: 'between',
      allowBlank: true,
      formulae: [min, max],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: titulo,
      error: mensaje,
    });
  const conFecha = (i: number, titulo: string) => {
    ws.getColumn(i + 1).numFmt = 'dd/mm/yyyy';
    validaciones(ws).add(rango(i), {
      type: 'date',
      operator: 'between',
      allowBlank: true,
      formulae: [new Date(Date.UTC(1990, 0, 1)), new Date(Date.UTC(2100, 11, 31))],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: titulo,
      error: 'Escribe una fecha válida (día/mes/año).',
    });
  };

  const equipo = etiquetasEquipo(d);
  cols.forEach((c, i) => {
    if (c.clave === 'tarea')
      validaciones(ws).add(rango(i), {
        type: 'textLength',
        operator: 'lessThanOrEqual',
        allowBlank: true,
        formulae: [LIMITES.nombre],
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: 'Tarea',
        error: `Máximo ${LIMITES.nombre} caracteres.`,
      });
    else if (c.clave === 'fase') {
      if (d.fases.length) conLista(i, lista('Fases', d.fases.map((f) => f.nombre)), 'Fase');
    } else if (c.clave === 'estado') conLista(i, lista('Estados', ESTADOS_TAREA.map((e) => e.label)), 'Estado');
    else if (c.clave === 'fecha_inicio' || c.clave === 'fecha_fin') conFecha(i, c.titulo);
    else if (c.clave === 'avance_real') conNumero(i, 'decimal', 0, 100, c.titulo, 'Escribe un número del 0 al 100.');
    else if (c.columna) {
      const col = c.columna;
      const fmt = formatoNumero(col);
      if (fmt && col.tipo !== 'fecha') ws.getColumn(i + 1).numFmt = fmt;
      if (col.tipo === 'lista') conLista(i, lista(col.nombre, col.opciones.map((o) => o.label)), col.nombre);
      else if (col.tipo === 'usuario' && equipo.length) conLista(i, lista(col.nombre, equipo.map((m) => m.etiqueta)), col.nombre);
      else if (col.tipo === 'check') conLista(i, lista(col.nombre, ['Sí', 'No']), col.nombre);
      else if (col.tipo === 'fecha') conFecha(i, col.nombre);
      else if (col.tipo === 'porcentaje') conNumero(i, 'decimal', 0, 100, col.nombre, 'Escribe un número del 0 al 100.');
      else if (col.tipo === 'duracion') conNumero(i, 'decimal', 0, 100000, col.nombre, 'Escribe un número de días mayor o igual a 0.');
      else if (col.tipo === 'moneda' || col.tipo === 'numero')
        conNumero(i, 'decimal', -1e12, 1e12, col.nombre, col.tipo === 'moneda' ? 'Escribe un valor en dólares (solo números).' : 'Escribe un número.');
    }
  });

  // ── Hoja de instrucciones (breve) ──
  instrucciones.getColumn(1).width = 4;
  instrucciones.getColumn(2).width = 26;
  instrucciones.getColumn(3).width = 16;
  instrucciones.getColumn(4).width = 70;
  instrucciones.getColumn(5).width = 13;
  const titulo = instrucciones.getCell('B2');
  titulo.value = 'Plantilla para importar tareas';
  titulo.font = { bold: true, size: 16, color: { argb: COLOR.normal } };
  instrucciones.getCell('B3').value = `${label(TIPOS_MEJORA, d.mejora.tipo)}: ${d.mejora.nombre}`;
  instrucciones.getCell('B3').font = { bold: true, color: { argb: COLOR.obligatoria } };
  const pasos = [
    'Escribe una tarea por fila en la hoja «Tareas», desde la fila 2.',
    'No cambies los nombres ni el orden de las columnas. Las columnas en magenta son obligatorias.',
    'Usa las listas desplegables (Fase, Estado, listas y personas del equipo).',
    'Fechas en formato día/mes/año. Números sin separador de miles (decimales con punto o coma).',
    'En el portal: Gestión de tareas › Excel › Importar. Antes de guardar verás los errores a corregir.',
    'La importación solo agrega tareas nuevas: no modifica ni borra las existentes.',
  ];
  pasos.forEach((p, i) => {
    instrucciones.getCell(`B${5 + i}`).value = `${i + 1}. ${p}`;
    instrucciones.mergeCells(`B${5 + i}:E${5 + i}`);
  });
  let fila = 6 + pasos.length;
  ['Columna', 'Tipo', 'Qué escribir', 'Obligatoria'].forEach((t, i) => {
    const c = instrucciones.getCell(fila, i + 2);
    c.value = t;
    c.font = { bold: true, color: { argb: COLOR.texto } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.normal } };
  });
  for (const c of cols) {
    fila++;
    instrucciones.getCell(fila, 2).value = c.titulo;
    instrucciones.getCell(fila, 3).value = c.tipo;
    instrucciones.getCell(fila, 4).value = c.ayuda;
    instrucciones.getCell(fila, 4).alignment = { wrapText: true, vertical: 'top' };
    instrucciones.getCell(fila, 5).value = c.obligatoria ? 'Sí' : 'No';
    if (c.obligatoria) instrucciones.getCell(fila, 2).font = { bold: true, color: { argb: COLOR.obligatoria } };
  }
  if (d.mejora.columnas_gestion) {
    fila += 2;
    instrucciones.getCell(fila, 2).value = 'Avance esperado y Desviación se calculan solos; por eso no están en la plantilla.';
    instrucciones.getCell(fila, 2).font = { italic: true, color: { argb: 'FF64748B' } };
  }
  if (!d.fases.length) {
    fila += 2;
    instrucciones.getCell(fila, 2).value = 'Esta mejora o proyecto aún no tiene fases: configúralas en el portal antes de importar.';
    instrucciones.getCell(fila, 2).font = { bold: true, color: { argb: COLOR.obligatoria } };
  }
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: 'visible' }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ───────────────────────── Exportación ───────────────────────── */

export async function generarExportacion(d: MejoraDetalle, hoy: string): Promise<Buffer> {
  const wb = libro();
  const cols = columnasExcel(d, true);
  const ws = wb.addWorksheet('Tareas', { properties: { tabColor: { argb: COLOR.normal } } });
  estiloEncabezado(ws, cols);
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.clave === 'fecha_inicio' || c.clave === 'fecha_fin') col.numFmt = 'dd/mm/yyyy';
    else if (c.columna) {
      const fmt = formatoNumero(c.columna);
      if (fmt) col.numFmt = fmt;
    }
  });

  const equipo = new Map(d.miembros.map((m) => [m.usuario_id, m.nombre]));
  const nombrePersona = (id: number) => equipo.get(id) ?? d.personas[id] ?? '';
  const valorPersonalizado = (c: Columna, v: ValorColumna | undefined): ExcelJS.CellValue => {
    if (v === null || v === undefined || v === '') return null;
    switch (c.tipo) {
      case 'fecha':
        return aFechaExcel(String(v));
      case 'check':
        return v ? 'Sí' : 'No';
      case 'lista':
        return c.opciones.find((o) => o.id === v)?.label ?? null;
      case 'usuario':
        return nombrePersona(Number(v)) || null;
      case 'texto':
        return String(v);
      default:
        return typeof v === 'number' ? v : Number(v);
    }
  };

  for (const f of d.fases)
    for (const t of f.tareas) {
      const fila = cols.map((c): ExcelJS.CellValue => {
        switch (c.clave) {
          case 'tarea':
            return t.nombre;
          case 'fase':
            return f.nombre;
          case 'estado':
            return label(ESTADOS_TAREA, t.estado);
          case 'fecha_inicio':
            return aFechaExcel(t.fecha_inicio);
          case 'fecha_fin':
            return aFechaExcel(t.fecha_fin);
          case 'avance_real':
            return t.avance_real ?? 0;
          case 'avance_esperado':
            return avanceEsperado(t, hoy);
          case 'desviacion':
            return desviacion(t, hoy);
          default:
            return valorPersonalizado(c.columna!, t.valores[c.columna!.id]);
        }
      });
      const r = ws.addRow(fila);
      if (estaVencida(t, hoy)) r.getCell(cols.findIndex((c) => c.clave === 'fecha_fin') + 1).font = { color: { argb: 'FFE11D48' }, bold: true };
    }

  // ── Resumen ──
  const res = wb.addWorksheet('Resumen', { properties: { tabColor: { argb: COLOR.obligatoria } } });
  res.getColumn(1).width = 6;
  res.getColumn(2).width = 40;
  for (let i = 3; i <= 9; i++) res.getColumn(i).width = 16;
  res.getCell('B1').value = d.mejora.nombre;
  res.getCell('B1').font = { bold: true, size: 15, color: { argb: COLOR.normal } };
  const tareas = d.fases.flatMap((f) => f.tareas);
  const total = progreso(tareas);
  const datos: [string, ExcelJS.CellValue][] = [
    ['Tipo', label(TIPOS_MEJORA, d.mejora.tipo)],
    ['Exportado el', aFechaExcel(hoy)],
    ['Tareas', total.total],
    ['Tareas listas', total.listas],
    ['Avance general', total.pct / 100],
    ['Tareas vencidas', tareas.filter((t) => estaVencida(t, hoy)).length],
  ];
  const m = d.mejora.columnas_gestion ? metricasGestion(tareas, hoy) : null;
  if (m) datos.push(['Avance real (promedio)', m.real / 100], ['Avance esperado (promedio)', m.esperado === null ? null : m.esperado / 100], ['Desviación (promedio)', m.desviacion === null ? null : m.desviacion / 100]);
  datos.forEach(([k, v], i) => {
    res.getCell(3 + i, 2).value = k;
    res.getCell(3 + i, 2).font = { bold: true };
    const c = res.getCell(3 + i, 3);
    c.value = v;
    if (v instanceof Date) c.numFmt = 'dd/mm/yyyy';
    else if (/Avance|Desviación/.test(k)) c.numFmt = '0%';
  });
  let fila = 4 + datos.length;
  const enc = ['N°', 'Fase', 'Estado', 'Tareas', 'Listas', 'Avance', ...(m ? ['Avance real', 'Avance esperado', 'Desviación'] : [])];
  enc.forEach((t, i) => {
    const c = res.getCell(fila, i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: COLOR.texto } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.normal } };
  });
  for (const f of d.fases) {
    fila++;
    const p = progreso(f.tareas);
    const mf = m ? metricasGestion(f.tareas, hoy) : null;
    const valores: ExcelJS.CellValue[] = [
      f.numero,
      f.nombre,
      { sin_iniciar: 'Sin iniciar', en_curso: 'En curso', completada: 'Completada' }[estadoFase(f.tareas)],
      p.total,
      p.listas,
      p.pct / 100,
      ...(mf ? [mf.real / 100, mf.esperado === null ? null : mf.esperado / 100, mf.desviacion === null ? null : mf.desviacion / 100] : []),
    ];
    valores.forEach((v, i) => {
      const c = res.getCell(fila, i + 1);
      c.value = v;
      if (i >= 5) c.numFmt = '0%';
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ───────────────────────── Lectura e importación ───────────────────────── */

/** Valor de una celda ya simplificado. `porcentaje`: la celda tiene formato % de Excel (0,45 = 45 %). */
export interface Celda {
  v: string | number | boolean | Date | null;
  errorExcel?: string;
  porcentaje?: boolean;
}

export function leerCelda(cell: Pick<ExcelJS.Cell, 'value' | 'numFmt'>): Celda {
  const fmt = (cell.numFmt ?? '').replace(/"[^"]*"/g, '');
  const porcentaje = fmt.includes('%');
  const simple = (v: unknown): Celda => {
    if (v === null || v === undefined) return { v: null };
    if (typeof v === 'string') return { v: v.trim() === '' ? null : v.trim() };
    if (typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return { v, porcentaje };
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if ('error' in o) return { v: null, errorExcel: String(o.error) };
      if ('result' in o || 'formula' in o || 'sharedFormula' in o) return simple(o.result);
      if (Array.isArray(o.richText)) return simple((o.richText as { text: string }[]).map((r) => r.text).join(''));
      if ('text' in o) return simple(o.text);
    }
    return { v: String(v) };
  };
  return simple(cell.value);
}

/**
 * «1.234,56», «1,234.56», «$ 1250», «12,5» → número. Con un solo separador, ese es el decimal.
 * «1.500» o «1,500» son ambiguos (¿mil quinientos o uno coma cinco?): no se adivinan, se rechazan.
 */
export function textoANumero(t: string): number {
  let s = t.replace(/[\s $%]|usd|d[ií]as?/gi, '');
  if (!s || /^[-+]?[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return NaN;
  const puntos = (s.match(/\./g) ?? []).length;
  const comas = (s.match(/,/g) ?? []).length;
  if (puntos && comas) {
    const decimal = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    s = s.split(decimal === '.' ? ',' : '.').join('').replace(',', '.');
  } else if (comas) s = comas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (puntos > 1) s = s.replace(/\./g, '');
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

const fechaValida = (a: number, m: number, d: number) => {
  const f = new Date(Date.UTC(a, m - 1, d));
  return a >= 1990 && a <= 2100 && f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
};
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Fecha de Excel (Date o número de serie) o texto «dd/mm/aaaa» / «aaaa-mm-dd» → 'AAAA-MM-DD'. */
export function aFechaISO(v: Celda['v']): string | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    const a = v.getUTCFullYear(), m = v.getUTCMonth() + 1, d = v.getUTCDate();
    return fechaValida(a, m, d) ? iso(a, m, d) : null;
  }
  if (typeof v === 'number') {
    if (v < 32874 || v > 73415) return null; // 1990-01-01 … 2100-12-31
    return aFechaISO(new Date(Math.round((v - 25569) * 86400000)));
  }
  if (typeof v !== 'string') return null;
  const t = v.trim();
  let r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(t);
  if (r) return fechaValida(+r[1], +r[2], +r[3]) ? iso(+r[1], +r[2], +r[3]) : null;
  r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?: .*)?$/.exec(t);
  if (r) {
    const a = r[3].length === 2 ? 2000 + +r[3] : +r[3];
    return fechaValida(a, +r[2], +r[1]) ? iso(a, +r[2], +r[1]) : null;
  }
  return null;
}

const comoTexto = (v: Celda['v']) => (v instanceof Date ? aFechaISO(v) ?? '' : v === null ? '' : String(v));
const ESTADOS: Record<string, EstadoTarea> = Object.fromEntries(ESTADOS_TAREA.flatMap((e) => [[normalizar(e.label), e.value], [normalizar(e.value.replace('_', ' ')), e.value]]));
const SI = new Set(['si', 's', 'x', 'yes', 'true', 'verdadero', '1', 'ok']);
const NO = new Set(['no', 'n', 'false', 'falso', '0']);

/** Tarea lista para insertar (valores en la forma que acepta el servidor). */
export interface TareaImportada {
  fila: number;
  fase_id: number;
  nombre: string;
  estado: EstadoTarea;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  avance_real: number | null;
  valores: Record<number, ValorColumna>;
}

export interface FilaHoja {
  numero: number;
  celdas: Celda[];
}

/**
 * Valida los encabezados y las filas de la hoja contra la configuración actual de la mejora.
 * Función pura: no toca la base de datos.
 */
export function validarHoja(encabezados: string[], filas: FilaHoja[], d: MejoraDetalle): { resultado: ResultadoImportacion; tareas: TareaImportada[] } {
  const errores: ProblemaImportacion[] = [];
  const avisos: ProblemaImportacion[] = [];
  const vacio = (): ResultadoImportacion => ({ total: filas.length, validas: 0, errores, avisos, por_fase: [] });
  if (!d.fases.length) {
    errores.push({ fila: null, columna: null, mensaje: 'Esta mejora o proyecto no tiene fases. Configura al menos una fase antes de importar.' });
    return { resultado: vacio(), tareas: [] };
  }

  // ── Encabezados: cada columna esperada toma el primer encabezado con su nombre ──
  const esperadas = columnasExcel(d, false);
  const calculadas = new Set(['avance esperado', 'desviacion']);
  const usados = new Set<number>();
  const posicion = new Map<string, number>();
  for (const c of esperadas) {
    const i = encabezados.findIndex((e, j) => !usados.has(j) && normalizar(e) === normalizar(c.titulo));
    if (i >= 0) {
      usados.add(i);
      posicion.set(c.clave, i);
    } else if (c.clave === 'tarea' || (c.clave === 'fase' && c.obligatoria))
      errores.push({ fila: 1, columna: c.titulo, mensaje: `Falta la columna obligatoria «${c.titulo}». Descarga la plantilla actualizada.` });
    else avisos.push({ fila: 1, columna: c.titulo, mensaje: `No se encontró la columna «${c.titulo}»: quedará vacía.` });
  }
  encabezados.forEach((e, j) => {
    if (usados.has(j) || !e.trim() || calculadas.has(normalizar(e))) return;
    avisos.push({ fila: 1, columna: e, mensaje: `La columna «${e}» no existe en esta mejora o proyecto: se ignorará.` });
  });
  if (errores.length) return { resultado: vacio(), tareas: [] };
  if (filas.length > MAX_FILAS_IMPORTACION) {
    errores.push({ fila: null, columna: null, mensaje: `El archivo tiene ${filas.length} filas; el máximo por importación es ${MAX_FILAS_IMPORTACION}.` });
    return { resultado: vacio(), tareas: [] };
  }

  // ── Catálogos para validar ──
  const fasesPorNombre = new Map<string, (typeof d.fases)[number]>();
  for (const f of d.fases) if (!fasesPorNombre.has(normalizar(f.nombre))) fasesPorNombre.set(normalizar(f.nombre), f);
  const equipo = etiquetasEquipo(d);
  const personaPor = new Map<string, number[]>();
  const agregarPersona = (k: string, id: number) => personaPor.set(normalizar(k), [...new Set([...(personaPor.get(normalizar(k)) ?? []), id])]);
  for (const m of equipo) {
    agregarPersona(m.nombre, m.id);
    agregarPersona(m.usuario, m.id);
    agregarPersona(m.etiqueta, m.id);
  }
  const existentes = new Set(d.fases.flatMap((f) => f.tareas.map((t) => `${f.id}|${normalizar(t.nombre)}`)));
  const enArchivo = new Map<string, number>();

  const tareas: TareaImportada[] = [];
  const conteoFase = new Map<number, number>();

  for (const fila of filas) {
    const errFila: ProblemaImportacion[] = [];
    const error = (columna: string, mensaje: string) => errFila.push({ fila: fila.numero, columna, mensaje });
    const aviso = (columna: string, mensaje: string) => avisos.push({ fila: fila.numero, columna, mensaje });
    const celda = (clave: string): Celda => {
      const i = posicion.get(clave);
      return i === undefined ? { v: null } : (fila.celdas[i] ?? { v: null });
    };
    // Errores de Excel (#N/A, #VALUE!…) en cualquier columna usada.
    for (const c of esperadas) {
      const x = celda(c.clave);
      if (x.errorExcel) error(c.titulo, `La celda tiene un error de Excel (${x.errorExcel}).`);
    }
    const numeroEn = (c: Celda): number => (typeof c.v === 'number' ? (c.porcentaje ? c.v * 100 : c.v) : typeof c.v === 'string' ? textoANumero(c.v) : NaN);

    // Tarea
    const nombre = comoTexto(celda('tarea').v).replace(/\s*[\r\n]+\s*/g, ' ').trim();
    if (!nombre) error('Tarea', 'Falta el nombre de la tarea.');
    else if (nombre.length > LIMITES.nombre) error('Tarea', `El nombre tiene ${nombre.length} caracteres; el máximo es ${LIMITES.nombre}.`);

    // Fase
    let fase: (typeof d.fases)[number] | undefined;
    const tFase = comoTexto(celda('fase').v).trim();
    if (!tFase) {
      if (d.fases.length === 1) fase = d.fases[0];
      else error('Fase', 'Falta la fase.');
    } else {
      fase = fasesPorNombre.get(normalizar(tFase));
      const num = /^(?:fase\s*)?(\d+)$/i.exec(tFase);
      if (!fase && num) fase = d.fases[Number(num[1]) - 1];
      if (!fase) error('Fase', `La fase «${tFase}» no existe. Fases: ${d.fases.map((f) => f.nombre).join(', ')}.`);
    }

    // Estado
    let estado: EstadoTarea = 'pendiente';
    const tEstado = comoTexto(celda('estado').v).trim();
    if (tEstado) {
      const e = ESTADOS[normalizar(tEstado)];
      if (e) estado = e;
      else error('Estado', `Estado no válido «${tEstado}». Usa: ${ESTADOS_TAREA.map((x) => x.label).join(', ')}.`);
    }

    // Fechas
    const fecha = (clave: 'fecha_inicio' | 'fecha_fin', titulo: string) => {
      const c = celda(clave);
      if (c.v === null) return null;
      const f = aFechaISO(c.v);
      if (!f) error(titulo, `Fecha no válida «${comoTexto(c.v)}». Usa día/mes/año, por ejemplo 15/03/2027.`);
      return f;
    };
    const fecha_inicio = fecha('fecha_inicio', 'Fecha inicio');
    const fecha_fin = fecha('fecha_fin', 'Fecha fin');
    if (fecha_inicio && fecha_fin && fecha_fin < fecha_inicio) error('Fecha fin', 'La fecha de fin es anterior a la fecha de inicio.');

    // Avance real
    let avance_real: number | null = null;
    if (d.mejora.columnas_gestion && celda('avance_real').v !== null) {
      const n = numeroEn(celda('avance_real'));
      if (!Number.isFinite(n) || n < 0 || n > 100) error('Avance real', `Debe ser un número del 0 al 100 (se leyó «${comoTexto(celda('avance_real').v)}»).`);
      else {
        avance_real = Math.round(n);
        if (avance_real !== n) aviso('Avance real', `${n} se redondeará a ${avance_real}.`);
      }
    }

    // Columnas personalizadas
    const valores: Record<number, ValorColumna> = {};
    for (const c of d.columnas) {
      const x = celda(`c${c.id}`);
      if (x.v === null || x.errorExcel) continue;
      const t = comoTexto(x.v).trim();
      const mal = (m: string) => error(c.nombre, m);
      switch (c.tipo) {
        case 'texto':
          if (t.length > LIMITES.textoLargo) mal(`Máximo ${LIMITES.textoLargo} caracteres.`);
          else valores[c.id] = t;
          break;
        case 'fecha': {
          const f = aFechaISO(x.v);
          if (!f) mal(`Fecha no válida «${t}». Usa día/mes/año.`);
          else valores[c.id] = f;
          break;
        }
        case 'duracion': {
          const n = numeroEn(x);
          if (!Number.isFinite(n) || n < 0 || n > 100000) mal(`Debe ser un número de días mayor o igual a 0 (se leyó «${t}»).`);
          else valores[c.id] = n;
          break;
        }
        case 'porcentaje': {
          const n = numeroEn(x);
          if (!Number.isFinite(n) || n < 0 || n > 100) mal(`Debe ser un número del 0 al 100 (se leyó «${t}»).`);
          else {
            const r = Math.round(n);
            if (r !== n) aviso(c.nombre, `${n} se redondeará a ${r}.`);
            valores[c.id] = r;
          }
          break;
        }
        case 'moneda':
        case 'numero': {
          const n = numeroEn({ ...x, porcentaje: false });
          if (!Number.isFinite(n) || Math.abs(n) >= 1e12) {
            mal(`${c.tipo === 'moneda' ? 'Valor en dólares' : 'Número'} no válido «${t}». Escribe solo el número, sin separador de miles (por ejemplo 1500 o 1250.50).`);
            break;
          }
          const dec = c.tipo === 'moneda' ? 2 : (c.decimales ?? 0);
          const f = 10 ** dec;
          const r = Math.round(n * f) / f;
          if (Math.abs(r - n) > 1e-9) aviso(c.nombre, `${n} se redondeará a ${r}${dec ? ` (${dec} decimales)` : ' (número entero)'}.`);
          valores[c.id] = r;
          break;
        }
        case 'check': {
          const k = normalizar(typeof x.v === 'boolean' ? String(x.v) : t);
          if (SI.has(k)) valores[c.id] = true;
          else if (NO.has(k)) valores[c.id] = false;
          else mal(`Escribe Sí o No (se leyó «${t}»).`);
          break;
        }
        case 'lista': {
          const o = c.opciones.find((op) => normalizar(op.label) === normalizar(t));
          if (o) valores[c.id] = o.id;
          else mal(`Opción no válida «${t}». Opciones: ${c.opciones.map((op) => op.label).join(', ')}.`);
          break;
        }
        case 'usuario': {
          let ids = personaPor.get(normalizar(t)) ?? [];
          if (!ids.length) {
            // Nombre completo u otro orden («Lucía Mendoza Ríos» → «Lucía Mendoza»): todas las palabras del nombre visible están en lo escrito.
            const escritas = new Set(normalizar(t).split(/\s+/).filter(Boolean));
            const candidatos = equipo.filter((m) => {
              const palabras = normalizar(m.nombre).split(/\s+/).filter(Boolean);
              return palabras.length > 1 && palabras.every((w) => escritas.has(w));
            });
            if (candidatos.length === 1) {
              ids = [candidatos[0].id];
              aviso(c.nombre, `«${t}» se asignará a ${candidatos[0].etiqueta}.`);
            }
          }
          if (ids.length === 1) valores[c.id] = ids[0];
          else if (ids.length > 1) mal(`Hay varias personas llamadas «${t}». Elige de la lista (incluye su usuario).`);
          else mal(`«${t}» no pertenece al equipo. Personas: ${equipo.map((m) => m.etiqueta).join(', ')}.`);
          break;
        }
      }
    }

    if (errFila.length) {
      errores.push(...errFila);
      continue;
    }
    // Posibles duplicados (no impiden importar).
    const clave = `${fase!.id}|${normalizar(nombre)}`;
    if (existentes.has(clave)) aviso('Tarea', `Ya existe una tarea «${nombre}» en la fase ${fase!.nombre}; se creará otra.`);
    else if (enArchivo.has(clave)) aviso('Tarea', `La tarea «${nombre}» se repite en el archivo (fila ${enArchivo.get(clave)}).`);
    enArchivo.set(clave, enArchivo.get(clave) ?? fila.numero);

    conteoFase.set(fase!.id, (conteoFase.get(fase!.id) ?? 0) + 1);
    tareas.push({ fila: fila.numero, fase_id: fase!.id, nombre, estado, fecha_inicio, fecha_fin, avance_real, valores });
  }

  if (!filas.length) errores.push({ fila: null, columna: null, mensaje: 'La hoja «Tareas» no tiene filas con datos.' });
  const recortar = (l: ProblemaImportacion[]) =>
    l.length > MAX_PROBLEMAS ? [...l.slice(0, MAX_PROBLEMAS), { fila: null, columna: null, mensaje: `… y ${l.length - MAX_PROBLEMAS} más.` }] : l;
  return {
    resultado: {
      total: filas.length,
      validas: tareas.length,
      errores: recortar(errores),
      avisos: recortar(avisos),
      por_fase: d.fases.filter((f) => conteoFase.has(f.id)).map((f) => ({ fase: f.nombre, tareas: conteoFase.get(f.id)! })),
    },
    tareas,
  };
}

/** Lee el .xlsx: busca la hoja «Tareas» (o la primera con una columna «Tarea») y su fila de encabezados. */
export async function leerLibro(archivo: Buffer): Promise<{ encabezados: string[]; filas: FilaHoja[] } | { error: string }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(archivo as unknown as ArrayBuffer);
  } catch {
    return { error: 'No se pudo leer el archivo. Debe ser un Excel .xlsx (si es .xls o .csv, ábrelo en Excel y guárdalo como .xlsx).' };
  }
  const hojas = [...wb.worksheets].sort((a, b) => Number(normalizar(b.name) === 'tareas') - Number(normalizar(a.name) === 'tareas'));
  for (const ws of hojas) {
    if (ws.state !== 'visible' && normalizar(ws.name) !== 'tareas') continue;
    // La fila de encabezados es la primera (de las 10 primeras) que tiene una celda «Tarea».
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const fila = ws.getRow(r);
      const encabezados: string[] = [];
      for (let c = 1; c <= fila.cellCount; c++) encabezados.push(comoTexto(leerCelda(fila.getCell(c)).v));
      if (!encabezados.some((e) => normalizar(e) === 'tarea')) continue;
      while (encabezados.length && !encabezados[encabezados.length - 1].trim()) encabezados.pop();
      const filas: FilaHoja[] = [];
      for (let i = r + 1; i <= ws.rowCount; i++) {
        const f = ws.getRow(i);
        const celdas = encabezados.map((_, c) => leerCelda(f.getCell(c + 1)));
        if (celdas.every((x) => x.v === null && !x.errorExcel)) continue; // fila vacía
        filas.push({ numero: i, celdas });
        if (filas.length > MAX_FILAS_IMPORTACION) break;
      }
      return { encabezados, filas };
    }
  }
  return { error: 'No se encontró la hoja «Tareas» con la columna «Tarea». Usa la plantilla descargada desde el portal.' };
}

/** Nombre de archivo seguro para Content-Disposition. */
export function cabeceraArchivo(nombre: string) {
  const limpio = nombre.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'archivo';
  const ascii = limpio.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '') || 'archivo';
  return `attachment; filename="${ascii}.xlsx"; filename*=UTF-8''${encodeURIComponent(limpio)}.xlsx`;
}
