/** Conversión y validación de valores de columnas personalizadas según su tipo. */
import type { TipoColumna } from '../shared/constants';
import { esFechaValida } from '../shared/logic';
import type { OpcionLista, ValorColumna } from '../shared/types';

import { ErrorValidacion } from './errores';
export { ErrorValidacion };

interface ColDef {
  nombre: string;
  tipo: TipoColumna;
  opciones: OpcionLista[];
  decimales?: number | null;
}

/** Convierte texto como "1,234.50", "$ 12" o "45 %" en número (o NaN). */
const aNumero = (v: unknown) => {
  if (typeof v === 'number') return v;
  const t = String(v).replace(/[$%\s]/g, '').trim();
  // "1.234,56" → 1234.56 ; "1,234.56" → 1234.56 ; "12,5" → 12.5
  const norm = /,\d{1,2}$/.test(t) && !/\.\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  return norm === '' ? NaN : Number(norm);
};

const vacio = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

/** Valida un valor recibido del cliente y lo convierte a su forma almacenada (TEXT) o null. */
export function serializarValor(col: ColDef, v: ValorColumna): string | null {
  if (vacio(v)) return null;
  const err = (msg: string) => new ErrorValidacion(`Columna "${col.nombre}": ${msg}`);
  switch (col.tipo) {
    case 'texto':
      if (typeof v !== 'string') throw err('se esperaba texto');
      if (v.length > 4000) throw err('máximo 4000 caracteres');
      return v;
    case 'fecha':
      if (!esFechaValida(v)) throw err('fecha inválida');
      return v;
    case 'duracion': {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100000) throw err('la duración debe ser un número de días mayor o igual a 0');
      return String(Math.round(n * 10) / 10);
    }
    case 'porcentaje': {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100) throw err('el porcentaje debe estar entre 0 y 100');
      return String(Math.round(n));
    }
    case 'check':
      if (typeof v !== 'boolean') throw err('se esperaba verdadero o falso');
      return v ? '1' : '0';
    case 'lista':
      if (typeof v !== 'string' || !col.opciones.some((o) => o.id === v)) throw err('opción no válida');
      return v;
    case 'moneda': {
      const n = aNumero(v);
      if (!Number.isFinite(n) || Math.abs(n) >= 1e13) throw err('se esperaba un valor en dólares');
      return (Math.round(n * 100) / 100).toFixed(2);
    }
    case 'numero': {
      const n = aNumero(v);
      if (!Number.isFinite(n) || Math.abs(n) >= 1e13) throw err('se esperaba un número');
      const f = 10 ** (col.decimales ?? 0);
      return String(Math.round(n * f) / f);
    }
    case 'usuario': {
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) throw err('usuario no válido');
      return String(n);
    }
  }
}

/** Convierte el TEXT almacenado al valor tipado que recibe el cliente. */
export function deserializarValor(tipo: TipoColumna, v: string | null): ValorColumna {
  if (v === null) return null;
  switch (tipo) {
    case 'duracion':
    case 'porcentaje':
    case 'moneda':
    case 'numero':
    case 'usuario':
      return Number(v);
    case 'check':
      return v === '1';
    default:
      return v;
  }
}

/**
 * Al cambiar el tipo u opciones de una columna, intenta conservar cada valor existente.
 * Si no es compatible con la nueva definición, el valor se vacía (null).
 */
export function convertirValor(anterior: ColDef, nueva: ColDef, almacenado: string | null, personas: Record<number, string> = {}): string | null {
  if (almacenado === null) return null;
  const tipado = deserializarValor(anterior.tipo, almacenado);
  let candidato: ValorColumna = tipado;

  if (anterior.tipo !== nueva.tipo) {
    // Representación textual del valor anterior.
    const comoTexto =
      anterior.tipo === 'lista'
        ? (anterior.opciones.find((o) => o.id === tipado)?.label ?? null)
        : anterior.tipo === 'check'
          ? tipado ? 'Sí' : 'No'
          : anterior.tipo === 'usuario'
            ? (personas[Number(tipado)] ?? null)
            : String(tipado);
    const numerico = ['duracion', 'porcentaje', 'moneda', 'numero'];
    switch (nueva.tipo) {
      case 'texto':
        candidato = comoTexto;
        break;
      case 'lista':
        candidato = nueva.opciones.find((o) => o.label.toLowerCase() === String(comoTexto).toLowerCase())?.id ?? null;
        break;
      case 'check':
        candidato = anterior.tipo === 'texto' && /^(s[ií]|true|1|x)$/i.test(String(comoTexto).trim()) ? true : null;
        break;
      case 'duracion':
      case 'porcentaje':
      case 'moneda':
      case 'numero':
        candidato = numerico.includes(anterior.tipo) ? (tipado as number) : comoTexto === null ? null : aNumero(comoTexto);
        if (typeof candidato === 'number' && Number.isNaN(candidato)) candidato = null;
        break;
      case 'usuario':
        candidato = null; // un usuario solo puede elegirse de la lista del equipo
        break;
      default:
        candidato = comoTexto;
    }
  }
  try {
    return serializarValor(nueva, candidato);
  } catch {
    return null;
  }
}
