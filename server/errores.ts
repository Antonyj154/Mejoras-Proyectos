export class ErrorHttp extends Error {
  constructor(public status: number, message: string, public codigo?: string) {
    super(message);
  }
}
export class ErrorValidacion extends ErrorHttp {
  constructor(message: string) {
    super(400, message);
  }
}
export class NoEncontrado extends ErrorHttp {
  constructor(message: string) {
    super(404, message);
  }
}
export class SinPermiso extends ErrorHttp {
  constructor(message = 'No tienes permiso para realizar esta acción') {
    super(403, message, 'SIN_PERMISO');
  }
}
export class NoAutenticado extends ErrorHttp {
  constructor(message = 'Tu sesión expiró. Inicia sesión nuevamente.') {
    super(401, message, 'NO_AUTENTICADO');
  }
}
