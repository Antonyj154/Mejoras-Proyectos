/** Validaciones compartidas entre cliente y servidor (zod). */
import { z } from 'zod';
import { ESTADOS_MEJORA, ESTADOS_TAREA, LIMITES, TIPOS_COLUMNA } from './constants';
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

export const crearMejoraSchema = z.object({ nombre: nombreSchema });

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
  })
  .partial()
  .strict();

export const actualizarFaseSchema = z
  .object({
    evidencia_avance: textoLibre(LIMITES.textoLargo),
    factor_evidencia: textoLibre(LIMITES.textoLargo),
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
  fase: z.number().int().min(1).max(6),
  valores: z.record(z.string(), valorColumna),
};

export const crearTareaSchema = z
  .object({
    nombre: tareaCampos.nombre,
    fase: tareaCampos.fase,
    estado: tareaCampos.estado.optional(),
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
  })
  .strict();

export const actualizarColumnaSchema = crearColumnaSchema.partial().strict();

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
