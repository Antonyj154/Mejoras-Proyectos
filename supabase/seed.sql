-- Datos de ejemplo opcionales. Ejecutar en el editor SQL después de las migraciones.
-- Si la mejora de demostración ya existe, no inserta nada.

do $$
declare
  id1 bigint;
  id2 bigint;
  resp bigint;
  sist bigint;
  pct bigint;
  dur bigint;
  cap bigint;
  ops jsonb;
  hoy date := current_date;
begin
  if exists (select 1 from mejoras where nombre = 'Automatización de conciliaciones bancarias') then
    raise notice 'Los datos de ejemplo ya existen; no se volvieron a insertar.';
    return;
  end if;

  id1 := crear_mejora('Automatización de conciliaciones bancarias');
  update mejoras set
    responsable = 'María Fernanda Torres',
    dueno_proceso = 'Gerencia de Tesorería',
    fecha_corte = hoy,
    objetivo = 'Reducir el tiempo de conciliación bancaria diaria y eliminar errores de digitación manual.',
    indicador_exito = 'Tiempo de conciliación < 2 h/día · Partidas conciliadas automáticamente ≥ 90 %',
    estado = 'en_implementacion',
    criterio_exito = 'Una implementación no se considera exitosa porque el proceso esté documentado o la solución esté disponible, sino porque funciona, es adoptada por el negocio y genera el resultado para el cual fue diseñada.'
  where id = id1;

  resp := crear_columna(id1, 'Responsable', 'texto', '[]'::jsonb);
  sist := crear_columna(id1, 'Sistema involucrado', 'lista',
    '[{"id":"nueva-1","label":"ERP"},{"id":"nueva-2","label":"Banca web"},{"id":"nueva-3","label":"RPA"}]'::jsonb);
  pct := crear_columna(id1, '% de avance', 'porcentaje', '[]'::jsonb);
  dur := crear_columna(id1, 'Duración estimada', 'duracion', '[]'::jsonb);
  cap := crear_columna(id1, 'Requiere capacitación', 'check', '[]'::jsonb);
  select opciones into ops from columnas where id = sist;

  perform crear_tarea(id1, 1, 'Levantar línea base de tiempos de conciliación', 'lista', (hoy - 40)::text, (hoy - 33)::text,
    jsonb_build_object(resp::text, 'Carlos Ruiz', sist::text, ops->0->>'id', pct::text, 100, dur::text, 5, cap::text, false));
  perform crear_tarea(id1, 1, 'Definir KPI y metas con Tesorería', 'lista', (hoy - 32)::text, (hoy - 28)::text,
    jsonb_build_object(resp::text, 'María F. Torres', sist::text, ops->0->>'id', pct::text, 100, dur::text, 3, cap::text, false));
  perform crear_tarea(id1, 2, 'Diseñar flujo TO-BE de conciliación', 'lista', (hoy - 27)::text, (hoy - 18)::text,
    jsonb_build_object(resp::text, 'Andrea Paz', sist::text, ops->0->>'id', pct::text, 100, dur::text, 7, cap::text, false));
  perform crear_tarea(id1, 2, 'Estandarizar reglas de emparejamiento', 'en_curso', (hoy - 17)::text, (hoy - 3)::text,
    jsonb_build_object(resp::text, 'Andrea Paz', sist::text, ops->0->>'id', pct::text, 70, dur::text, 10, cap::text, false));
  perform crear_tarea(id1, 3, 'Documentar procedimiento operativo', 'en_curso', (hoy - 10)::text, (hoy + 4)::text,
    jsonb_build_object(resp::text, 'Luis Mena', sist::text, ops->0->>'id', pct::text, 40, dur::text, 8, cap::text, true));
  perform crear_tarea(id1, 3, 'Configurar conexión con extractos bancarios', 'bloqueada', (hoy - 8)::text, (hoy + 2)::text,
    jsonb_build_object(resp::text, 'Equipo TI', sist::text, ops->1->>'id', pct::text, 20, dur::text, 6, cap::text, false));
  perform crear_tarea(id1, 4, 'Pruebas integrales con datos reales', 'pendiente', (hoy + 5)::text, (hoy + 15)::text,
    jsonb_build_object(resp::text, 'Carlos Ruiz', sist::text, ops->2->>'id', pct::text, 0, dur::text, 10, cap::text, false));
  perform crear_tarea(id1, 4, 'Acta de aceptación de usuarios', 'pendiente', (hoy + 16)::text, (hoy + 20)::text,
    jsonb_build_object(resp::text, 'María F. Torres', sist::text, ops->0->>'id', pct::text, 0, dur::text, 2, cap::text, false));
  perform crear_tarea(id1, 5, 'Capacitar a analistas de Tesorería', 'pendiente', (hoy + 21)::text, (hoy + 26)::text,
    jsonb_build_object(resp::text, 'Luis Mena', sist::text, ops->0->>'id', pct::text, 0, dur::text, 4, cap::text, true));

  update fases set
    evidencia_avance = 'Línea base levantada: 6,5 h/día. KPI aprobados por Tesorería.',
    factor_evidencia = 'Ficha de la iniciativa aprobada por el dueño del proceso'
  where mejora_id = id1 and numero = 1;
  update fases set
    evidencia_avance = 'Flujo TO-BE aprobado; reglas de emparejamiento al 70 %.',
    factor_evidencia = 'Procedimiento aprobado y publicado'
  where mejora_id = id1 and numero = 2;
  update fases set
    evidencia_avance = 'Procedimiento en borrador; conexión bancaria pendiente de credenciales.'
  where mejora_id = id1 and numero = 3;

  perform crear_riesgo(id1, 'Credenciales de acceso a la banca web aún no entregadas por el banco');
  perform crear_riesgo(id1, 'Disponibilidad limitada de analistas durante el cierre de mes');

  id2 := crear_mejora('Gestión digital de solicitudes de compra');
  perform crear_columna(id2, 'Área responsable', 'texto', '[]'::jsonb);
  perform crear_columna(id2, 'Proveedor', 'texto', '[]'::jsonb);
  perform crear_columna(id2, 'Fecha de aprobación', 'fecha', '[]'::jsonb);
  perform crear_columna(id2, 'Requiere capacitación', 'check', '[]'::jsonb);
  perform crear_tarea(id2, 1, 'Mapear proceso actual de compras', 'pendiente', null, null, null);

  perform crear_mejora('Estandarización del cierre contable mensual');
end $$;
