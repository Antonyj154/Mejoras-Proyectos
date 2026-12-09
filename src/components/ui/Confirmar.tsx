import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Boton } from './Boton';
import { Modal } from './Modal';

export function Confirmar({
  abierto,
  titulo,
  children,
  textoConfirmar = 'Eliminar',
  onConfirmar,
  onCancelar,
  ocupado,
}: {
  abierto: boolean;
  titulo: string;
  children: ReactNode;
  textoConfirmar?: string;
  onConfirmar: () => void;
  onCancelar: () => void;
  ocupado?: boolean;
}) {
  return (
    <Modal
      abierto={abierto}
      onClose={onCancelar}
      titulo={titulo}
      ancho="max-w-md"
      pie={
        <>
          <Boton onClick={onCancelar}>Cancelar</Boton>
          <Boton variante="peligro" onClick={onConfirmar} disabled={ocupado} autoFocus>
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      <div className="flex gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-50">
          <AlertTriangle className="size-5 text-rose-600" />
        </div>
        <div className="text-[15px] leading-relaxed text-tinta">{children}</div>
      </div>
    </Modal>
  );
}
