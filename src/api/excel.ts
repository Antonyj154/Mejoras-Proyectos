/** Descarga de plantilla / exportación y envío del archivo a importar (Excel por mejora o proyecto). */
import type { ResultadoImportacion } from '../../shared/types';
import { TAMANO_MAXIMO_EXCEL } from '../../shared/constants';
import { hoyISO } from '../lib/formato';
import { ErrorApi, http } from './http';

export { TAMANO_MAXIMO_EXCEL };

/** Nombre del archivo según Content-Disposition (prefiere filename* en UTF-8). */
function nombreArchivo(cabecera: string | null, porDefecto: string) {
  if (!cabecera) return porDefecto;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      /* usa el nombre simple */
    }
  }
  return /filename="([^"]+)"/i.exec(cabecera)?.[1] ?? porDefecto;
}

async function descargar(ruta: string, porDefecto: string) {
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, { credentials: 'same-origin' });
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con el servidor');
  }
  if (!res.ok) {
    const datos = await res.json().catch(() => ({}));
    throw new ErrorApi(res.status, datos.error ?? `Error ${res.status}`, datos.codigo);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo(res.headers.get('content-disposition'), porDefecto);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const descargarPlantilla = (mejoraId: number) => descargar(`/mejoras/${mejoraId}/excel/plantilla`, 'Plantilla tareas.xlsx');
export const exportarExcel = (mejoraId: number) => descargar(`/mejoras/${mejoraId}/excel/exportar?hoy=${hoyISO()}`, 'Tareas.xlsx');

/** Lee el archivo como base64 (sin el prefijo data:). */
export function leerBase64(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).replace(/^data:[^,]*,/, ''));
    lector.onerror = () => reject(new ErrorApi(0, 'No se pudo leer el archivo'));
    lector.readAsDataURL(archivo);
  });
}

/** confirmar=false solo valida; confirmar=true importa (todo o nada). */
export const importarExcel = (mejoraId: number, archivo: string, confirmar: boolean) =>
  http<ResultadoImportacion>('POST', `/mejoras/${mejoraId}/excel/importar`, { archivo, confirmar });
