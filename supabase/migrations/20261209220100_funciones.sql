-- Mutaciones atómicas y lecturas del portal.
-- Depende de 20261209220000_esquema.sql.

create or replace function interno.guardar_valores(
  p_mejora_id bigint,
  p_tarea_id bigint,
  p_valores jsonb
) returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_clave text;
  v_val jsonb;
  v_cid bigint;
  v_col columnas%rowtype;
  v_texto text;
begin
  if p_valores is null or p_valores = 'null'::jsonb then
    return;
  end if;
  if jsonb_typeof(p_valores) <> 'object' then
    raise exception 'Los valores de columnas no son válidos' using errcode = 'PT400';
  end if;

  for v_clave, v_val in select key, value from jsonb_each(p_valores)
  loop
    begin
      v_cid := v_clave::bigint;
    exception
      when others then
        raise exception 'Una de las columnas no pertenece a esta mejora' using errcode = 'PT400';
    end;
    select * into v_col from columnas where id = v_cid and mejora_id = p_mejora_id;
    if not found then
      raise exception 'Una de las columnas no pertenece a esta mejora' using errcode = 'PT400';
    end if;
    v_texto := validar_valor(v_col.nombre, v_col.tipo, v_col.opciones, v_val);
    insert into valores (tarea_id, columna_id, valor)
    values (p_tarea_id, v_cid, v_texto)
    on conflict (tarea_id, columna_id) do update set valor = excluded.valor;
  end loop;
end;
$$;

create or replace function public.crear_mejora(p_nombre text)
returns bigint
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_id bigint;
  v_nombre text := btrim(p_nombre);
begin
  if v_nombre is null or v_nombre = '' then
    raise exception 'El nombre es obligatorio' using errcode = 'PT400';
  end if;
  if char_length(v_nombre) > 200 then
    raise exception 'Máximo 200 caracteres' using errcode = 'PT400';
  end if;

  insert into mejoras (nombre) values (v_nombre) returning id into v_id;
  insert into fases (mejora_id, numero)
  select v_id, numero from fases_catalogo order by numero;

  if (select count(*) from fases where mejora_id = v_id) <> 6 then
    raise exception 'No se pudieron crear las 6 fases' using errcode = 'PT400';
  end if;
  return v_id;
end;
$$;

create or replace function public.crear_tarea(
  p_mejora_id bigint,
  p_fase integer,
  p_nombre text,
  p_estado text default 'pendiente',
  p_fecha_inicio text default null,
  p_fecha_fin text default null,
  p_valores jsonb default null
) returns bigint
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_fase bigint;
  v_id bigint;
  v_nombre text := btrim(p_nombre);
  v_estado text := coalesce(p_estado, 'pendiente');
  v_inicio date;
  v_fin date;
  v_orden integer;
begin
  select id into v_fase from fases where mejora_id = p_mejora_id and numero = p_fase;
  if v_fase is null then
    if not exists (select 1 from mejoras where id = p_mejora_id) then
      raise exception 'La mejora no existe' using errcode = 'PT404';
    end if;
    raise exception 'La fase no existe' using errcode = 'PT404';
  end if;
  if v_nombre is null or v_nombre = '' then
    raise exception 'El nombre es obligatorio' using errcode = 'PT400';
  end if;
  if char_length(v_nombre) > 200 then
    raise exception 'Máximo 200 caracteres' using errcode = 'PT400';
  end if;
  if v_estado not in ('pendiente', 'en_curso', 'bloqueada', 'lista') then
    raise exception 'Estado de tarea no válido' using errcode = 'PT400';
  end if;
  v_inicio := fecha_texto(p_fecha_inicio);
  v_fin := fecha_texto(p_fecha_fin);
  if v_inicio is not null and v_fin is not null and v_fin < v_inicio then
    raise exception 'La fecha de fin no puede ser anterior a la fecha de inicio' using errcode = 'PT400';
  end if;

  v_orden := coalesce((select max(orden) from tareas where fase_id = v_fase), -1) + 1;
  insert into tareas (fase_id, nombre, estado, fecha_inicio, fecha_fin, orden)
  values (v_fase, v_nombre, v_estado, v_inicio, v_fin, v_orden)
  returning id into v_id;

  perform guardar_valores(p_mejora_id, v_id, p_valores);
  return v_id;
end;
$$;

create or replace function public.actualizar_tarea(
  p_mejora_id bigint,
  p_tarea_id bigint,
  p_patch jsonb
) returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_actual tareas%rowtype;
  v_fase_num integer;
  v_fase_id bigint;
  v_nueva bigint;
  v_nombre text;
  v_estado text;
  v_inicio date;
  v_fin date;
  v_orden integer;
  v_mueve boolean := false;
begin
  select t.* into v_actual
  from tareas t
  join fases f on f.id = t.fase_id
  where t.id = p_tarea_id and f.mejora_id = p_mejora_id;
  if not found then
    raise exception 'La tarea no existe en esta mejora' using errcode = 'PT404';
  end if;

  if p_patch is null or p_patch = 'null'::jsonb then
    return;
  end if;
  if jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Los datos de la tarea no son válidos' using errcode = 'PT400';
  end if;

  v_nombre := v_actual.nombre;
  v_estado := v_actual.estado;
  v_inicio := v_actual.fecha_inicio;
  v_fin := v_actual.fecha_fin;
  v_fase_id := v_actual.fase_id;

  if p_patch ? 'nombre' then
    v_nombre := btrim(p_patch->>'nombre');
    if v_nombre is null or v_nombre = '' then
      raise exception 'El nombre es obligatorio' using errcode = 'PT400';
    end if;
    if char_length(v_nombre) > 200 then
      raise exception 'Máximo 200 caracteres' using errcode = 'PT400';
    end if;
  end if;
  if p_patch ? 'estado' then
    v_estado := p_patch->>'estado';
    if v_estado not in ('pendiente', 'en_curso', 'bloqueada', 'lista') then
      raise exception 'Estado de tarea no válido' using errcode = 'PT400';
    end if;
  end if;
  if p_patch ? 'fecha_inicio' then
    v_inicio := fecha_texto(case when p_patch->'fecha_inicio' = 'null'::jsonb then null else p_patch->>'fecha_inicio' end);
  end if;
  if p_patch ? 'fecha_fin' then
    v_fin := fecha_texto(case when p_patch->'fecha_fin' = 'null'::jsonb then null else p_patch->>'fecha_fin' end);
  end if;
  if v_inicio is not null and v_fin is not null and v_fin < v_inicio then
    raise exception 'La fecha de fin no puede ser anterior a la fecha de inicio' using errcode = 'PT400';
  end if;

  if p_patch ? 'fase' then
    begin
      v_fase_num := (p_patch->>'fase')::integer;
    exception
      when others then
        raise exception 'Fase inválida' using errcode = 'PT400';
    end;
    if v_fase_num < 1 or v_fase_num > 6 then
      raise exception 'Fase inválida' using errcode = 'PT400';
    end if;
    select id into v_nueva from fases where mejora_id = p_mejora_id and numero = v_fase_num;
    if v_nueva is null then
      raise exception 'La fase no existe' using errcode = 'PT404';
    end if;
    if v_nueva <> v_fase_id then
      v_fase_id := v_nueva;
      v_orden := coalesce((select max(orden) from tareas where fase_id = v_nueva), -1) + 1;
      v_mueve := true;
    end if;
  end if;

  update tareas set
    nombre = v_nombre,
    estado = v_estado,
    fecha_inicio = v_inicio,
    fecha_fin = v_fin,
    fase_id = v_fase_id,
    orden = case when v_mueve then v_orden else orden end
  where id = p_tarea_id;

  if p_patch ? 'valores' and p_patch->'valores' is not null and p_patch->'valores' <> 'null'::jsonb then
    perform guardar_valores(p_mejora_id, p_tarea_id, p_patch->'valores');
  end if;
end;
$$;

create or replace function public.eliminar_tarea(p_mejora_id bigint, p_tarea_id bigint)
returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  delete from tareas t
  using fases f
  where t.id = p_tarea_id and t.fase_id = f.id and f.mejora_id = p_mejora_id;
  if not found then
    raise exception 'La tarea no existe en esta mejora' using errcode = 'PT404';
  end if;
end;
$$;

create or replace function public.reordenar_tareas(
  p_mejora_id bigint,
  p_numero integer,
  p_ids bigint[]
) returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_fase bigint;
  v_ids bigint[] := coalesce(p_ids, '{}');
  v_existentes bigint[];
  v_i integer;
begin
  if cardinality(v_ids) > 5000 then
    raise exception 'Demasiados elementos para reordenar' using errcode = 'PT400';
  end if;
  select id into v_fase from fases where mejora_id = p_mejora_id and numero = p_numero;
  if v_fase is null then
    raise exception 'La fase no existe' using errcode = 'PT404';
  end if;
  select coalesce(array_agg(id), '{}') into v_existentes from tareas where fase_id = v_fase;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x)
     or cardinality(v_ids) <> cardinality(v_existentes)
     or exists (select 1 from unnest(v_existentes) e where e <> all (v_ids))
  then
    raise exception 'El nuevo orden debe incluir exactamente las tareas de la fase' using errcode = 'PT400';
  end if;
  for v_i in 1..cardinality(v_ids) loop
    update tareas set orden = v_i - 1 where id = v_ids[v_i] and fase_id = v_fase;
  end loop;
end;
$$;

create or replace function public.crear_columna(
  p_mejora_id bigint,
  p_nombre text,
  p_tipo text,
  p_opciones jsonb default '[]'::jsonb
) returns bigint
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_id bigint;
  v_nombre text := btrim(p_nombre);
  v_ops jsonb := '[]'::jsonb;
  v_orden integer;
begin
  if not exists (select 1 from mejoras where id = p_mejora_id) then
    raise exception 'La mejora no existe' using errcode = 'PT404';
  end if;
  if (select count(*) from columnas where mejora_id = p_mejora_id) >= 40 then
    raise exception 'Se alcanzó el máximo de 40 columnas por mejora' using errcode = 'PT400';
  end if;
  if v_nombre is null or v_nombre = '' then
    raise exception 'El nombre de la columna es obligatorio' using errcode = 'PT400';
  end if;
  if char_length(v_nombre) > 80 then
    raise exception 'Máximo 80 caracteres' using errcode = 'PT400';
  end if;
  if p_tipo not in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje') then
    raise exception 'Tipo de columna no válido' using errcode = 'PT400';
  end if;
  if p_tipo = 'lista' then
    v_ops := normalizar_opciones(coalesce(p_opciones, '[]'::jsonb));
    if jsonb_array_length(v_ops) = 0 then
      raise exception 'Agrega al menos una opción a la lista desplegable' using errcode = 'PT400';
    end if;
  end if;

  v_orden := coalesce((select max(orden) from columnas where mejora_id = p_mejora_id), -1) + 1;
  insert into columnas (mejora_id, nombre, tipo, opciones, orden)
  values (p_mejora_id, v_nombre, p_tipo, v_ops, v_orden)
  returning id into v_id;

  insert into valores (tarea_id, columna_id, valor)
  select t.id, v_id, null
  from tareas t
  join fases f on f.id = t.fase_id
  where f.mejora_id = p_mejora_id;

  if v_nombre ~* 'responsable' and p_tipo in ('texto', 'lista') then
    update mejoras
    set columna_responsable_id = v_id
    where id = p_mejora_id and columna_responsable_id is null;
  end if;
  return v_id;
end;
$$;

create or replace function public.actualizar_columna(
  p_mejora_id bigint,
  p_columna_id bigint,
  p_patch jsonb
) returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_ant columnas%rowtype;
  v_nombre text;
  v_tipo text;
  v_ops jsonb;
  v_rec record;
begin
  select * into v_ant from columnas where id = p_columna_id and mejora_id = p_mejora_id;
  if not found then
    raise exception 'La columna no existe en esta mejora' using errcode = 'PT404';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Los datos de la columna no son válidos' using errcode = 'PT400';
  end if;

  if p_patch ? 'nombre' then
    v_nombre := btrim(p_patch->>'nombre');
    if v_nombre is null or v_nombre = '' then
      raise exception 'El nombre de la columna es obligatorio' using errcode = 'PT400';
    end if;
    if char_length(v_nombre) > 80 then
      raise exception 'Máximo 80 caracteres' using errcode = 'PT400';
    end if;
  else
    v_nombre := v_ant.nombre;
  end if;

  if p_patch ? 'tipo' then
    v_tipo := p_patch->>'tipo';
    if v_tipo not in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje') then
      raise exception 'Tipo de columna no válido' using errcode = 'PT400';
    end if;
  else
    v_tipo := v_ant.tipo;
  end if;

  if v_tipo = 'lista' then
    if p_patch ? 'opciones' then
      v_ops := normalizar_opciones(p_patch->'opciones');
    else
      v_ops := v_ant.opciones;
    end if;
    if jsonb_array_length(v_ops) = 0 then
      raise exception 'Agrega al menos una opción a la lista desplegable' using errcode = 'PT400';
    end if;
  else
    v_ops := '[]'::jsonb;
  end if;

  update columnas
  set nombre = v_nombre, tipo = v_tipo, opciones = v_ops
  where id = p_columna_id;

  for v_rec in select tarea_id, valor from valores where columna_id = p_columna_id
  loop
    update valores
    set valor = convertir_valor(v_ant.tipo, v_ant.opciones, v_tipo, v_ops, v_rec.valor, v_nombre)
    where tarea_id = v_rec.tarea_id and columna_id = p_columna_id;
  end loop;
end;
$$;

create or replace function public.eliminar_columna(p_mejora_id bigint, p_columna_id bigint)
returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  delete from columnas where id = p_columna_id and mejora_id = p_mejora_id;
  if not found then
    raise exception 'La columna no existe en esta mejora' using errcode = 'PT404';
  end if;
end;
$$;

create or replace function public.reordenar_columnas(p_mejora_id bigint, p_ids bigint[])
returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_ids bigint[] := coalesce(p_ids, '{}');
  v_existentes bigint[];
  v_i integer;
begin
  if not exists (select 1 from mejoras where id = p_mejora_id) then
    raise exception 'La mejora no existe' using errcode = 'PT404';
  end if;
  if cardinality(v_ids) > 5000 then
    raise exception 'Demasiados elementos para reordenar' using errcode = 'PT400';
  end if;
  select coalesce(array_agg(id), '{}') into v_existentes from columnas where mejora_id = p_mejora_id;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x)
     or cardinality(v_ids) <> cardinality(v_existentes)
     or exists (select 1 from unnest(v_existentes) e where e <> all (v_ids))
  then
    raise exception 'El nuevo orden debe incluir exactamente las columnas de la mejora' using errcode = 'PT400';
  end if;
  for v_i in 1..cardinality(v_ids) loop
    update columnas set orden = v_i - 1 where id = v_ids[v_i] and mejora_id = p_mejora_id;
  end loop;
end;
$$;

create or replace function public.crear_riesgo(p_mejora_id bigint, p_descripcion text)
returns bigint
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_id bigint;
  v_desc text := btrim(p_descripcion);
  v_orden integer;
begin
  if not exists (select 1 from mejoras where id = p_mejora_id) then
    raise exception 'La mejora no existe' using errcode = 'PT404';
  end if;
  if v_desc is null or v_desc = '' then
    raise exception 'Describe el riesgo o alerta' using errcode = 'PT400';
  end if;
  if char_length(v_desc) > 4000 then
    raise exception 'Máximo 4000 caracteres' using errcode = 'PT400';
  end if;
  v_orden := coalesce((select max(orden) from riesgos where mejora_id = p_mejora_id), -1) + 1;
  insert into riesgos (mejora_id, descripcion, orden)
  values (p_mejora_id, v_desc, v_orden)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.actualizar_riesgo(
  p_mejora_id bigint,
  p_riesgo_id bigint,
  p_patch jsonb
) returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_desc text;
  v_resuelto boolean;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Los datos del riesgo no son válidos' using errcode = 'PT400';
  end if;
  if p_patch ? 'descripcion' then
    v_desc := btrim(p_patch->>'descripcion');
    if v_desc is null or v_desc = '' then
      raise exception 'Describe el riesgo o alerta' using errcode = 'PT400';
    end if;
    if char_length(v_desc) > 4000 then
      raise exception 'Máximo 4000 caracteres' using errcode = 'PT400';
    end if;
  end if;
  if p_patch ? 'resuelto' then
    if jsonb_typeof(p_patch->'resuelto') <> 'boolean' then
      raise exception 'El estado del riesgo no es válido' using errcode = 'PT400';
    end if;
    v_resuelto := (p_patch->>'resuelto')::boolean;
  end if;
  if not (p_patch ? 'descripcion') and not (p_patch ? 'resuelto') then
    return;
  end if;

  update riesgos set
    descripcion = case when p_patch ? 'descripcion' then v_desc else descripcion end,
    resuelto = case when p_patch ? 'resuelto' then v_resuelto else resuelto end
  where id = p_riesgo_id and mejora_id = p_mejora_id;
  if not found then
    raise exception 'El riesgo no existe en esta mejora' using errcode = 'PT404';
  end if;
end;
$$;

create or replace function public.eliminar_riesgo(p_mejora_id bigint, p_riesgo_id bigint)
returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  delete from riesgos where id = p_riesgo_id and mejora_id = p_mejora_id;
  if not found then
    raise exception 'El riesgo no existe en esta mejora' using errcode = 'PT404';
  end if;
end;
$$;

create or replace function public.obtener_detalle(p_id bigint)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, interno
as $$
declare
  v_mejora mejoras%rowtype;
  v_columnas jsonb;
  v_fases jsonb;
  v_riesgos jsonb;
begin
  select * into v_mejora from mejoras where id = p_id;
  if not found then
    raise exception 'La mejora no existe' using errcode = 'PT404';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'mejora_id', c.mejora_id,
      'nombre', c.nombre,
      'tipo', c.tipo,
      'opciones', c.opciones,
      'orden', c.orden
    ) order by c.orden, c.id
  ), '[]'::jsonb)
  into v_columnas
  from columnas c
  where c.mejora_id = p_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'mejora_id', f.mejora_id,
      'numero', f.numero,
      'nombre', cat.nombre,
      'descripcion', cat.descripcion,
      'evidencia_avance', f.evidencia_avance,
      'factor_evidencia', f.factor_evidencia,
      'tareas', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'id', t.id,
            'fase_id', t.fase_id,
            'fase', f.numero,
            'nombre', t.nombre,
            'estado', t.estado,
            'fecha_inicio', t.fecha_inicio,
            'fecha_fin', t.fecha_fin,
            'orden', t.orden,
            'created_at', t.created_at,
            'updated_at', t.updated_at,
            'valores', (
              select coalesce(jsonb_object_agg(
                c.id::text,
                deserializar_valor(c.tipo, v.valor)
              ), '{}'::jsonb)
              from columnas c
              left join valores v on v.columna_id = c.id and v.tarea_id = t.id
              where c.mejora_id = p_id
            )
          ) order by t.orden, t.id
        ), '[]'::jsonb)
        from tareas t
        where t.fase_id = f.id
      )
    ) order by f.numero
  ), '[]'::jsonb)
  into v_fases
  from fases f
  join fases_catalogo cat on cat.numero = f.numero
  where f.mejora_id = p_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'mejora_id', r.mejora_id,
      'descripcion', r.descripcion,
      'resuelto', r.resuelto,
      'orden', r.orden,
      'created_at', r.created_at
    ) order by r.resuelto, r.orden, r.id
  ), '[]'::jsonb)
  into v_riesgos
  from riesgos r
  where r.mejora_id = p_id;

  return jsonb_build_object(
    'mejora', jsonb_build_object(
      'id', v_mejora.id,
      'nombre', v_mejora.nombre,
      'responsable', v_mejora.responsable,
      'dueno_proceso', v_mejora.dueno_proceso,
      'fecha_corte', v_mejora.fecha_corte,
      'objetivo', v_mejora.objetivo,
      'indicador_exito', v_mejora.indicador_exito,
      'estado', v_mejora.estado,
      'criterio_exito', v_mejora.criterio_exito,
      'columna_responsable_id', v_mejora.columna_responsable_id,
      'created_at', v_mejora.created_at,
      'updated_at', v_mejora.updated_at
    ),
    'fases', v_fases,
    'columnas', v_columnas,
    'riesgos', v_riesgos
  );
end;
$$;

create or replace function public.listar_mejoras()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, interno
as $$
begin
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'nombre', m.nombre,
        'estado', m.estado,
        'responsable', m.responsable,
        'created_at', m.created_at,
        'updated_at', m.updated_at,
        'riesgos_activos', (
          select count(*)::int from riesgos r where r.mejora_id = m.id and not r.resuelto
        ),
        'tareas', (
          select coalesce(jsonb_agg(
            jsonb_build_object('numero', f.numero, 'estado', t.estado)
          ), '[]'::jsonb)
          from tareas t
          join fases f on f.id = t.fase_id
          where f.mejora_id = m.id
        )
      ) order by m.created_at desc, m.id desc
    )
    from mejoras m
  ), '[]'::jsonb);
end;
$$;

revoke all on function interno.guardar_valores(bigint, bigint, jsonb) from public;
grant execute on function interno.guardar_valores(bigint, bigint, jsonb) to anon, authenticated, service_role;

grant execute on function public.crear_mejora(text) to anon, authenticated, service_role;
grant execute on function public.crear_tarea(bigint, integer, text, text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.actualizar_tarea(bigint, bigint, jsonb) to anon, authenticated, service_role;
grant execute on function public.eliminar_tarea(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.reordenar_tareas(bigint, integer, bigint[]) to anon, authenticated, service_role;
grant execute on function public.crear_columna(bigint, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.actualizar_columna(bigint, bigint, jsonb) to anon, authenticated, service_role;
grant execute on function public.eliminar_columna(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.reordenar_columnas(bigint, bigint[]) to anon, authenticated, service_role;
grant execute on function public.crear_riesgo(bigint, text) to anon, authenticated, service_role;
grant execute on function public.actualizar_riesgo(bigint, bigint, jsonb) to anon, authenticated, service_role;
grant execute on function public.eliminar_riesgo(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.obtener_detalle(bigint) to anon, authenticated, service_role;
grant execute on function public.listar_mejoras() to anon, authenticated, service_role;

comment on function public.crear_mejora(text) is
  'Crea una mejora y sus 6 fases en una sola transacción.';
comment on function public.obtener_detalle(bigint) is
  'Detalle completo de una mejora, con valores de columnas ya tipados.';

-- Para que la API de datos vea las tablas y funciones nuevas sin reiniciar.
notify pgrst, 'reload schema';
