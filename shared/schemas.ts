/** Validaciones compartidas entre cliente y servidor (zod). */
import { z } from 'zod';
import { ESTADOS_MEJORA, ESTADOS_TAREA, LIMITES, TAMANO_MAXIMO_EXCEL, ROLES, ROLES_MEJORA, TIPOS_COLUMNA, TIPOS_MEJORA } from './constants';
import { problemaClave } from './usuarios';
import { esFechaValida } from './logic';

const texto = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`);
const textoLibre = (max: number) => z.string().max(max, `Máximo ${max} caracteres`);
const fecha = z
  .string()
  .nullable()
  .transform((v) => (v === '' ? null : v))
  .refine((v) => v === null || esFechaValida(v), 'Fecha inválida (formato AAAA-MM-DD)');

export const nombreSchema = texto(LIMITES.nombre).min(1, 'El nombre es obligatorio');

const enumOf = <T extends readonly { value: string }[]>(list: T) =>
  z.enum(list.map((i) => i.value) as [T[number]['value'], ...T[number]['value'][]]);

export const miembrosSchema = z
  .array(z.object({ usuario_id: z.number().int().positive(), rol: enumOf(ROLES_MEJORA) }).strict())
  .max(200)
  .refine((m) => new Set(m.map((x) => x.usuario_id)).size === m.length, 'Un usuario está repetido en el equipo');

export const actualizarMiembrosSchema = z.object({ miembros: miembrosSchema }).strict();

export const actualizarMejoraSchema = z
  .object({
    nombre: nombreSchema,
    responsable: texto(LIMITES.textoCorto),
    dueno_proceso: texto(LIMITES.textoCorto),
    fecha_corte: fecha,
    objetivo: textoLibre(LIMITES.textoLargo),
    indicador_exito: textoLibre(LIMITES.textoLargo),
    estado: enumOf(ESTADOS_MEJORA),
    criterio_exito: textoLibre(LIMITES.textoLargo),
    columna_responsable_id: z.number().int().positive().nullable(),
    columnas_gestion: z.boolean(),
  })
  .partial()
  .strict();

const faseEntrada = z
  .object({
    id: z.number().int().positive().optional(),
    nombre: texto(120).min(1, 'Cada fase necesita un nombre'),
    descripcion: texto(300).optional().default(''),
  })
  .strict();
const listaFases = z.array(faseEntrada).max(LIMITES.fases, `Máximo ${LIMITES.fases} fases`);

/** Estructura completa de fases (crear, renombrar, reordenar y eliminar en una sola operación). */
export const estructuraFasesSchema = z
  .object({ fases: listaFases })
  .strict()
  .refine((v) => new Set(v.fases.filter((f) => f.id).map((f) => f.id)).size === v.fases.filter((f) => f.id).length, 'Una fase está repetida');

export const actualizarFaseSchema = z
  .object({
    evidencia_avance: textoLibre(LIMITES.textoLargo),
    factor_clave_exito: textoLibre(LIMITES.textoLargo),
  })
  .partial()
  .strict();

const valorColumna = z.union([z.string(), z.number(), z.boolean(), z.null()]);

const rangoFechas = <T extends { fecha_inicio?: string | null; fecha_fin?: string | null }>(v: T) =>
  !(v.fecha_inicio && v.fecha_fin && v.fecha_fin < v.fecha_inicio);
const msgRango = { message: 'La fecha de fin no puede ser anterior a la fecha de inicio', path: ['fecha_fin'] };

const tareaCampos = {
  nombre: nombreSchema,
  estado: enumOf(ESTADOS_TAREA),
  fecha_inicio: fecha,
  fecha_fin: fecha,
  fase_id: z.number().int().positive(),
  avance_real: z.number().int().min(0, 'El avance real va de 0 a 100').max(100, 'El avance real va de 0 a 100').nullable(),
  valores: z.record(z.string(), valorColumna),
};

export const crearTareaSchema = z
  .object({
    nombre: tareaCampos.nombre,
    fase_id: tareaCampos.fase_id,
    estado: tareaCampos.estado.optional(),
    avance_real: tareaCampos.avance_real.optional(),
    fecha_inicio: tareaCampos.fecha_inicio.optional(),
    fecha_fin: tareaCampos.fecha_fin.optional(),
    valores: tareaCampos.valores.optional(),
  })
  .strict()
  .refine(rangoFechas, msgRango);

export const actualizarTareaSchema = z.object(tareaCampos).partial().strict();

export const reordenarSchema = z.object({ ids: z.array(z.number().int().positive()).max(5000) }).strict();

const opcionSchema = z.object({
  id: z.string().min(1).max(40),
  label: texto(100).min(1, 'Las opciones no pueden estar vacías'),
});

const opcionesSchema = z
  .array(opcionSchema)
  .max(LIMITES.opcionesLista)
  .refine((ops) => new Set(ops.map((o) => o.label.toLowerCase())).size === ops.length, 'Hay opciones repetidas')
  .refine((ops) => new Set(ops.map((o) => o.id)).size === ops.length, 'Identificadores de opción repetidos');

export const crearColumnaSchema = z
  .object({
    nombre: texto(80).min(1, 'El nombre de la columna es obligatorio'),
    tipo: enumOf(TIPOS_COLUMNA),
    opciones: opcionesSchema.optional(),
    decimales: z.number().int().min(0).max(4).nullable().optional(),
  })
  .strict();

export const actualizarColumnaSchema = crearColumnaSchema.partial().strict();

/** Crear mejora/proyecto: nombre + plantilla. Fases, columnas y gestión son opcionales (por defecto, los de la plantilla). */
export const crearMejoraSchema = z
  .object({
    nombre: nombreSchema,
    tipo: enumOf(TIPOS_MEJORA).optional().default('mejora'),
    fases: listaFases.optional(),
    columnas: z.array(crearColumnaSchema).max(LIMITES.columnas).optional(),
    columnas_gestion: z.boolean().optional(),
    miembros: miembrosSchema.optional(),
  })
  .strict();

/** Fecha «de hoy» que envía el navegador (su zona horaria) para calcular vencidas y avance esperado. */
export const hoySchema = z.string().refine(esFechaValida);

export const crearRiesgoSchema = z
  .object({ descripcion: texto(LIMITES.textoLargo).min(1, 'Describe el riesgo o alerta') })
  .strict();

export const actualizarRiesgoSchema = z
  .object({
    descripcion: texto(LIMITES.textoLargo).min(1, 'Describe el riesgo o alerta'),
    resuelto: z.boolean(),
  })
  .partial()
  .strict();

export { rangoFechas };

/* ───────────── Usuarios y acceso ───────────── */
const parteNombre = (etiqueta: string) =>
  z
    .string()
    .trim()
    .min(1, `${etiqueta} es obligatorio`)
    .max(60, `${etiqueta}: máximo 60 caracteres`)
    .regex(/^[\p{L}][\p{L} '.-]*$/u, `${etiqueta}: solo letras, espacios, apóstrofo o guion`);

export const nombresSchema = z.object({
  primer_nombre: parteNombre('El primer nombre'),
  segundo_nombre: z.union([parteNombre('El segundo nombre'), z.literal('')]).optional().default(''),
  primer_apellido: parteNombre('El primer apellido'),
  segundo_apellido: parteNombre('El segundo apellido'),
});

export const registroSchema = nombresSchema.strict();
export const crearUsuarioSchema = nombresSchema.extend({ rol: enumOf(ROLES).nullable().optional() }).strict();
export const actualizarUsuarioSchema = nombresSchema
  .partial()
  .extend({ rol: enumOf(ROLES).optional(), activo: z.boolean().optional() })
  .strict();

export const loginSchema = z
  .object({ usuario: z.string().trim().min(1, 'Ingresa tu usuario').max(80), clave: z.string().min(1, 'Ingresa tu contraseña').max(200) })
  .strict();

export const cambiarClaveSchema = z
  .object({
    actual: z.string().min(1, 'Ingresa tu contraseña actual').max(200),
    nueva: z.string().superRefine((v, ctx) => {
      const p = problemaClave(v);
      if (p) ctx.addIssue({ code: 'custom', message: p });
    }),
  })
  .strict()
  .refine((v) => v.actual !== v.nueva, { message: 'La nueva contraseña debe ser distinta de la actual', path: ['nueva'] });

/** Importación de tareas desde Excel: el archivo .xlsx viaja en base64 dentro del JSON. */
export const importarExcelSchema = z.object({
  archivo: z
    .string({ message: 'Falta el archivo' })
    .min(1, 'Falta el archivo')
    .max(Math.ceil((TAMANO_MAXIMO_EXCEL * 4) / 3) + 16, 'El archivo supera los 3 MB'),
  /** false: solo valida y devuelve el resumen. true: valida e importa si no hay errores. */
  confirmar: z.boolean().default(false),
});
