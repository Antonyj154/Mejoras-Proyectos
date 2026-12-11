import clsx from 'clsx';
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

interface Props {
  valor: string;
  onGuardar: (v: string) => void;
  multilinea?: boolean;
  filas?: number;
  obligatorio?: boolean;
  placeholder?: string;
  className?: string;
  maxLength?: number;
  ariaLabel?: string;
  tipo?: InputHTMLAttributes<HTMLInputElement>['type'];
  /** ms de espera mientras se escribe antes de guardar (0 = solo al salir del campo) */
  espera?: number;
  /** Solo lectura (sin permiso para editar). */
  soloLectura?: boolean;
}

/**
 * Campo editable en línea con guardado automático:
 * guarda tras una pausa al escribir y al salir del campo. Mientras el usuario edita,
 * no se sobrescribe con datos del servidor.
 */
export function CampoAuto({
  valor,
  onGuardar,
  multilinea,
  filas = 3,
  obligatorio,
  placeholder,
  className,
  maxLength,
  ariaLabel,
  tipo = 'text',
  espera = 800,
  soloLectura,
}: Props) {
  const [local, setLocal] = useState(valor);
  const editando = useRef(false);
  const ultimoGuardado = useRef(valor);
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!editando.current) {
      setLocal(valor);
      ultimoGuardado.current = valor;
    }
  }, [valor]);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  const guardar = (v: string) => {
    clearTimeout(temporizador.current);
    const limpio = multilinea ? v : v.trim();
    if (obligatorio && !limpio) return false;
    if (limpio === ultimoGuardado.current) return true;
    ultimoGuardado.current = limpio;
    onGuardar(limpio);
    return true;
  };

  const cambiar = (v: string) => {
    setLocal(v);
    editando.current = true;
    clearTimeout(temporizador.current);
    if (espera > 0) temporizador.current = setTimeout(() => guardar(v), espera);
  };

  const salir = () => {
    editando.current = false;
    if (!guardar(local)) setLocal(ultimoGuardado.current); // obligatorio vacío → restaurar
  };

  const comunes = {
    value: local,
    placeholder: soloLectura ? '—' : placeholder,
    maxLength,
    'aria-label': ariaLabel,
    readOnly: soloLectura,
    onFocus: () => (editando.current = true),
    onBlur: salir,
    className: clsx('campo', soloLectura && 'campo-lectura', className),
  };

  if (multilinea)
    return <textarea {...comunes} rows={filas} onChange={(e) => cambiar(e.target.value)} className={clsx(comunes.className, 'resize-none leading-snug')} />;

  return (
    <input
      {...comunes}
      type={tipo}
      disabled={soloLectura && tipo === 'date'}
      onChange={(e) => (tipo === 'date' ? (setLocal(e.target.value), (ultimoGuardado.current !== e.target.value && onGuardar(e.target.value)), (ultimoGuardado.current = e.target.value)) : cambiar(e.target.value))}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
