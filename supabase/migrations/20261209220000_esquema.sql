-- Esquema del Portal de Gestión de Mejoras.
-- Aplicar sobre una base vacía, en orden de nombre de archivo.
-- Idempotente en una base vacía: no borra objetos previos ni asume datos.

-- Roles de la API de Supabase. En un proyecto real ya existen; en una base
-- local se crean para poder probar los mismos grants.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema if not exists interno;
revoke all on schema interno from public;
grant usage on schema interno to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

comment on schema interno is
  'Funciones internas (validación, triggers). No está expuesto en la API de datos.';

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.fases_catalogo (
  numero integer primary key check (numero between 1 and 6),
  nombre text not null,
  descripcion text not null
);

create table public.mejoras (
  id bigint generated always as identity primary key,
  nombre text not null check (char_length(btrim(nombre)) > 0),
  responsable text not null default '',
  dueno_proceso text not null default '',
  fecha_corte date,
  objetivo text not null default '',
  indicador_exito text not null default '',
  estado text not null default 'en_diseno'
    check (estado in ('en_diseno', 'en_implementacion', 'estabilizada')),
  criterio_exito text not null default '',
  columna_responsable_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mejoras_nombre_len check (char_length(nombre) <= 200),
  constraint mejoras_responsable_len check (char_length(responsable) <= 200),
  constraint mejoras_dueno_len check (char_length(dueno_proceso) <= 200),
  constraint mejoras_objetivo_len check (char_length(objetivo) <= 4000),
  constraint mejoras_indicador_len check (char_length(indicador_exito) <= 4000),
  constraint mejoras_criterio_len check (char_length(criterio_exito) <= 4000)
);

create table public.fases (
  id bigint generated always as identity primary key,
  mejora_id bigint not null references public.mejoras (id) on delete cascade,
  numero integer not null references public.fases_catalogo (numero),
  evidencia_avance text not null default '',
  factor_evidencia text not null default '',
  constraint fases_mejora_numero_key unique (mejora_id, numero),
  constraint fases_evidencia_len check (char_length(evidencia_avance) <= 4000),
  constraint fases_factor_len check (char_length(factor_evidencia) <= 4000)
);

create table public.tareas (
  id bigint generated always as identity primary key,
  fase_id bigint not null references public.fases (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) > 0),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_curso', 'bloqueada', 'lista')),
  fecha_inicio date,
  fecha_fin date,
  orden integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tareas_fechas_check check (
    fecha_inicio is null or fecha_fin is null or fecha_fin >= fecha_inicio
  ),
  constraint tareas_nombre_len check (char_length(nombre) <= 200)
);

create table public.columnas (
  id bigint generated always as identity primary key,
  mejora_id bigint not null references public.mejoras (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) > 0),
  tipo text not null check (tipo in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje')),
  opciones jsonb not null default '[]'::jsonb,
  orden integer not null,
  constraint columnas_nombre_len check (char_length(nombre) <= 80)
);

-- La mejora apunta a una de sus columnas. SET NULL evita el ciclo con el
-- ON DELETE CASCADE de columnas: al borrar la columna (o la mejora) la
-- referencia se vacía en lugar de bloquear el borrado.
alter table public.mejoras
  add constraint mejoras_columna_responsable_id_fkey
  foreign key (columna_responsable_id) references public.columnas (id) on delete set null;

create table public.valores (
  tarea_id bigint not null references public.tareas (id) on delete cascade,
  columna_id bigint not null references public.columnas (id) on delete cascade,
  valor text,
  primary key (tarea_id, columna_id)
);

create table public.riesgos (
  id bigint generated always as identity primary key,
  mejora_id bigint not null references public.mejoras (id) on delete cascade,
  descripcion text not null,
  resuelto boolean not null default false,
  orden integer not null,
  created_at timestamptz not null default now(),
  constraint riesgos_descripcion_vacia check (char_length(btrim(descripcion)) > 0),
  constraint riesgos_descripcion_len check (char_length(descripcion) <= 4000)
);

create index tareas_fase_id_orden_idx on public.tareas (fase_id, orden);
create index columnas_mejora_id_orden_idx on public.columnas (mejora_id, orden);
create index valores_columna_id_idx on public.valores (columna_id);
create index riesgos_mejora_id_orden_idx on public.riesgos (mejora_id, orden);
create index mejoras_columna_responsable_id_idx on public.mejoras (columna_responsable_id);

comment on table public.fases_catalogo is 'Las 6 fases fijas del Modelo de Gestión de Implementaciones.';
comment on table public.mejoras is 'Iniciativa de mejora. Sus 6 fases se crean en la misma transacción.';
comment on column public.mejoras.columna_responsable_id is
  'Columna personalizada (texto o lista) que alimenta el responsable de Próximos pasos.';

-- ---------------------------------------------------------------------------
-- Ayudas de validación (mismo criterio que el servidor original)
-- ---------------------------------------------------------------------------

create or replace function interno.texto_numero_js(n numeric)
returns text
language plpgsql
immutable
set search_path = public, interno
as $$
declare
  t text;
begin
  if n = trunc(n) then
    return trunc(n)::bigint::text;
  end if;
  t := n::text;
  if position('.' in t) > 0 then
    t := rtrim(rtrim(t, '0'), '.');
  end if;
  return t;
end;
$$;

create or replace function interno.deserializar_valor(p_tipo text, p_valor text)
returns jsonb
language plpgsql
immutable
set search_path = public, interno
as $$
begin
  if p_valor is null then
    return 'null'::jsonb;
  end if;
  if p_tipo in ('duracion', 'porcentaje') then
    return to_jsonb(p_valor::numeric);
  elsif p_tipo = 'check' then
    return to_jsonb(p_valor = '1');
  else
    return to_jsonb(p_valor);
  end if;
end;
$$;

create or replace function interno.validar_valor(
  p_nombre text,
  p_tipo text,
  p_opciones jsonb,
  p_valor jsonb
) returns text
language plpgsql
stable
set search_path = public, interno
as $$
declare
  v_tipo_json text;
  v_texto text;
  n numeric;
begin
  if p_valor is null or p_valor = 'null'::jsonb then
    return null;
  end if;
  v_tipo_json := jsonb_typeof(p_valor);
  if v_tipo_json = 'string' and btrim(p_valor #>> '{}') = '' then
    return null;
  end if;

  if p_tipo = 'texto' then
    if v_tipo_json <> 'string' then
      raise exception 'Columna "%": se esperaba texto', p_nombre using errcode = 'PT400';
    end if;
    v_texto := p_valor #>> '{}';
    if char_length(v_texto) > 4000 then
      raise exception 'Columna "%": máximo 4000 caracteres', p_nombre using errcode = 'PT400';
    end if;
    return v_texto;
  elsif p_tipo = 'fecha' then
    if v_tipo_json <> 'string' then
      raise exception 'Columna "%": fecha inválida', p_nombre using errcode = 'PT400';
    end if;
    v_texto := p_valor #>> '{}';
    if v_texto !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Columna "%": fecha inválida', p_nombre using errcode = 'PT400';
    end if;
    begin
      if v_texto::date::text is distinct from v_texto then
        raise exception 'Columna "%": fecha inválida', p_nombre using errcode = 'PT400';
      end if;
    exception
      when others then
        raise exception 'Columna "%": fecha inválida', p_nombre using errcode = 'PT400';
    end;
    return v_texto;
  elsif p_tipo in ('duracion', 'porcentaje') then
    begin
      if v_tipo_json = 'number' then
        n := (p_valor #>> '{}')::numeric;
      elsif v_tipo_json = 'string' then
        n := replace(btrim(p_valor #>> '{}'), ',', '.')::numeric;
      else
        raise exception 'nan';
      end if;
    exception
      when others then
        if p_tipo = 'duracion' then
          raise exception 'Columna "%": la duración debe ser un número de días mayor o igual a 0', p_nombre using errcode = 'PT400';
        else
          raise exception 'Columna "%": el porcentaje debe estar entre 0 y 100', p_nombre using errcode = 'PT400';
        end if;
    end;
    if p_tipo = 'duracion' then
      if n < 0 or n > 100000 then
        raise exception 'Columna "%": la duración debe ser un número de días mayor o igual a 0', p_nombre using errcode = 'PT400';
      end if;
      n := round(n * 10, 0) / 10;
      return texto_numero_js(n);
    end if;
    if n < 0 or n > 100 then
      raise exception 'Columna "%": el porcentaje debe estar entre 0 y 100', p_nombre using errcode = 'PT400';
    end if;
    return round(n, 0)::bigint::text;
  elsif p_tipo = 'check' then
    if v_tipo_json <> 'boolean' then
      raise exception 'Columna "%": se esperaba verdadero o falso', p_nombre using errcode = 'PT400';
    end if;
    return case when p_valor = 'true'::jsonb then '1' else '0' end;
  elsif p_tipo = 'lista' then
    if v_tipo_json <> 'string' then
      raise exception 'Columna "%": opción no válida', p_nombre using errcode = 'PT400';
    end if;
    v_texto := p_valor #>> '{}';
    if not exists (
      select 1
      from jsonb_array_elements(coalesce(p_opciones, '[]'::jsonb)) elem
      where elem->>'id' = v_texto
    ) then
      raise exception 'Columna "%": opción no válida', p_nombre using errcode = 'PT400';
    end if;
    return v_texto;
  end if;

  raise exception 'Tipo de columna no válido' using errcode = 'PT400';
end;
$$;

create or replace function interno.normalizar_opciones(p_opciones jsonb)
returns jsonb
language plpgsql
volatile
set search_path = public, interno
as $$
declare
  resultado jsonb := '[]'::jsonb;
  elem jsonb;
  v_id text;
  v_label text;
  etiquetas text[] := '{}';
  ids text[] := '{}';
begin
  if p_opciones is null or p_opciones = 'null'::jsonb then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_opciones) <> 'array' then
    raise exception 'Las opciones de la lista no son válidas' using errcode = 'PT400';
  end if;
  if jsonb_array_length(p_opciones) > 50 then
    raise exception 'Máximo 50 opciones' using errcode = 'PT400';
  end if;

  for elem in select value from jsonb_array_elements(p_opciones)
  loop
    v_id := elem->>'id';
    v_label := btrim(elem->>'label');
    if v_label is null or v_label = '' then
      raise exception 'Las opciones no pueden estar vacías' using errcode = 'PT400';
    end if;
    if char_length(v_label) > 100 then
      raise exception 'Máximo 100 caracteres' using errcode = 'PT400';
    end if;
    if v_id is null or v_id = '' or v_id like 'nueva-%' then
      v_id := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    end if;
    if char_length(v_id) > 40 then
      raise exception 'Identificador de opción demasiado largo' using errcode = 'PT400';
    end if;
    if lower(v_label) = any (etiquetas) then
      raise exception 'Hay opciones repetidas' using errcode = 'PT400';
    end if;
    if v_id = any (ids) then
      raise exception 'Identificadores de opción repetidos' using errcode = 'PT400';
    end if;
    etiquetas := array_append(etiquetas, lower(v_label));
    ids := array_append(ids, v_id);
    resultado := resultado || jsonb_build_array(jsonb_build_object('id', v_id, 'label', v_label));
  end loop;

  return resultado;
end;
$$;

create or replace function interno.convertir_valor(
  p_tipo_ant text,
  p_opciones_ant jsonb,
  p_tipo_nuevo text,
  p_opciones_nuevas jsonb,
  p_almacenado text,
  p_nombre text
) returns text
language plpgsql
stable
set search_path = public, interno
as $$
declare
  v_texto text;
  v_id text;
  v_candidato jsonb;
begin
  if p_almacenado is null then
    return null;
  end if;

  if p_tipo_ant is not distinct from p_tipo_nuevo then
    v_candidato := deserializar_valor(p_tipo_ant, p_almacenado);
  else
    if p_tipo_ant = 'lista' then
      select elem->>'label' into v_texto
      from jsonb_array_elements(coalesce(p_opciones_ant, '[]'::jsonb)) elem
      where elem->>'id' = p_almacenado
      limit 1;
    elsif p_tipo_ant = 'check' then
      v_texto := case when p_almacenado = '1' then 'Sí' else 'No' end;
    elsif p_tipo_ant in ('duracion', 'porcentaje') then
      v_texto := texto_numero_js(p_almacenado::numeric);
    else
      v_texto := p_almacenado;
    end if;

    if p_tipo_nuevo = 'texto' then
      v_candidato := case when v_texto is null then 'null'::jsonb else to_jsonb(v_texto) end;
    elsif p_tipo_nuevo = 'lista' then
      if v_texto is null then
        v_candidato := 'null'::jsonb;
      else
        select elem->>'id' into v_id
        from jsonb_array_elements(coalesce(p_opciones_nuevas, '[]'::jsonb)) elem
        where lower(elem->>'label') = lower(v_texto)
        limit 1;
        v_candidato := case when v_id is null then 'null'::jsonb else to_jsonb(v_id) end;
      end if;
    elsif p_tipo_nuevo = 'check' then
      if p_tipo_ant = 'texto' and v_texto is not null and btrim(v_texto) ~* '^(s[ií]|true|1|x)$' then
        v_candidato := 'true'::jsonb;
      else
        v_candidato := 'null'::jsonb;
      end if;
    elsif p_tipo_nuevo in ('duracion', 'porcentaje') then
      if v_texto is null then
        v_candidato := 'null'::jsonb;
      else
        v_candidato := to_jsonb(btrim(replace(replace(v_texto, '%', ''), ',', '.')));
      end if;
    else
      v_candidato := case when v_texto is null then 'null'::jsonb else to_jsonb(v_texto) end;
    end if;
  end if;

  begin
    return validar_valor(p_nombre, p_tipo_nuevo, p_opciones_nuevas, v_candidato);
  exception
    when others then
      return null;
  end;
end;
$$;

create or replace function interno.fecha_texto(p text)
returns date
language plpgsql
immutable
set search_path = public, interno
as $$
declare
  t text;
begin
  if p is null or btrim(p) = '' then
    return null;
  end if;
  t := btrim(p);
  if t !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Fecha inválida (formato AAAA-MM-DD)' using errcode = 'PT400';
  end if;
  begin
    if t::date::text is distinct from t then
      raise exception 'Fecha inválida (formato AAAA-MM-DD)' using errcode = 'PT400';
    end if;
  exception
    when others then
      raise exception 'Fecha inválida (formato AAAA-MM-DD)' using errcode = 'PT400';
  end;
  return t::date;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function interno.tocar(p_mejora_id bigint)
returns void
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if p_mejora_id is null then
    return;
  end if;
  update mejoras set updated_at = now() where id = p_mejora_id;
end;
$$;

create or replace function interno.fases_no_borrar()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  -- Durante el ON DELETE CASCADE de la mejora, la fila padre ya no es visible.
  if exists (select 1 from mejoras where id = old.mejora_id) then
    raise exception 'Las fases no pueden eliminarse' using errcode = 'PT400';
  end if;
  return old;
end;
$$;

create or replace function interno.valores_misma_mejora()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_tarea bigint;
  v_col bigint;
begin
  select f.mejora_id into v_tarea
  from tareas t
  join fases f on f.id = t.fase_id
  where t.id = new.tarea_id;
  select mejora_id into v_col from columnas where id = new.columna_id;
  if v_tarea is not null and v_col is not null and v_tarea <> v_col then
    raise exception 'La columna no pertenece a la mejora de la tarea' using errcode = 'PT400';
  end if;
  return new;
end;
$$;

create or replace function interno.catalogo_fijo()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'El catálogo de fases es fijo y no se puede eliminar' using errcode = 'PT400';
  end if;
  if new.numero is distinct from old.numero then
    raise exception 'El número de fase del catálogo no se puede cambiar' using errcode = 'PT400';
  end if;
  return new;
end;
$$;

create or replace function interno.mejoras_antes_de_actualizar()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_tipo text;
  v_mejora bigint;
begin
  new.updated_at := now();
  if new.columna_responsable_id is not null
     and new.columna_responsable_id is distinct from old.columna_responsable_id then
    select tipo, mejora_id into v_tipo, v_mejora
    from columnas
    where id = new.columna_responsable_id;
    if v_mejora is distinct from new.id then
      raise exception 'La columna no existe en esta mejora' using errcode = 'PT400';
    end if;
    if v_tipo not in ('texto', 'lista') then
      raise exception 'La columna de responsable debe ser de tipo Texto o Lista desplegable' using errcode = 'PT400';
    end if;
  end if;
  return new;
end;
$$;

create or replace function interno.fases_antes_de_actualizar()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if new.id is distinct from old.id
     or new.mejora_id is distinct from old.mejora_id
     or new.numero is distinct from old.numero then
    raise exception 'La estructura de fases no se puede cambiar' using errcode = 'PT400';
  end if;
  return new;
end;
$$;

create or replace function interno.tareas_antes_de_escribir()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if tg_op = 'INSERT' then
    if new.orden is null then
      new.orden := coalesce((select max(orden) from tareas where fase_id = new.fase_id), -1) + 1;
    end if;
    return new;
  end if;
  if (new.nombre, new.estado, new.fecha_inicio, new.fecha_fin, new.fase_id)
     is distinct from
     (old.nombre, old.estado, old.fecha_inicio, old.fecha_fin, old.fase_id) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function interno.columnas_antes_de_escribir()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if new.tipo not in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje') then
    raise exception 'Tipo de columna no válido' using errcode = 'PT400';
  end if;
  if new.nombre is null or char_length(btrim(new.nombre)) = 0 then
    raise exception 'El nombre de la columna es obligatorio' using errcode = 'PT400';
  end if;
  if char_length(new.nombre) > 80 then
    raise exception 'Máximo 80 caracteres' using errcode = 'PT400';
  end if;
  if new.tipo = 'lista' then
    new.opciones := normalizar_opciones(coalesce(new.opciones, '[]'::jsonb));
    if jsonb_array_length(new.opciones) = 0 then
      raise exception 'Agrega al menos una opción a la lista desplegable' using errcode = 'PT400';
    end if;
  else
    new.opciones := '[]'::jsonb;
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from columnas where mejora_id = new.mejora_id) >= 40 then
      raise exception 'Se alcanzó el máximo de 40 columnas por mejora' using errcode = 'PT400';
    end if;
    if new.orden is null then
      new.orden := coalesce((select max(orden) from columnas where mejora_id = new.mejora_id), -1) + 1;
    end if;
  end if;
  return new;
end;
$$;

create or replace function interno.columnas_despues()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_mejora bigint;
begin
  if tg_op = 'DELETE' then
    v_mejora := old.mejora_id;
  else
    v_mejora := new.mejora_id;
    if tg_op = 'UPDATE' and new.tipo not in ('texto', 'lista') then
      update mejoras
      set columna_responsable_id = null
      where id = new.mejora_id and columna_responsable_id = new.id;
    end if;
  end if;
  perform tocar(v_mejora);
  return null;
end;
$$;

create or replace function interno.tocar_desde_hijo()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
declare
  v_mejora bigint;
  v_fase bigint;
  v_tarea bigint;
begin
  if tg_table_name = 'fases' then
    v_mejora := case when tg_op = 'DELETE' then old.mejora_id else new.mejora_id end;
  elsif tg_table_name = 'riesgos' then
    v_mejora := case when tg_op = 'DELETE' then old.mejora_id else new.mejora_id end;
  elsif tg_table_name = 'tareas' then
    v_fase := case when tg_op = 'DELETE' then old.fase_id else new.fase_id end;
    select mejora_id into v_mejora from fases where id = v_fase;
  elsif tg_table_name = 'valores' then
    v_tarea := case when tg_op = 'DELETE' then old.tarea_id else new.tarea_id end;
    select f.mejora_id into v_mejora
    from tareas t
    join fases f on f.id = t.fase_id
    where t.id = v_tarea;
  end if;
  perform tocar(v_mejora);
  return null;
end;
$$;

create or replace function interno.riesgos_antes_de_insertar()
returns trigger
language plpgsql
security invoker
set search_path = public, interno
as $$
begin
  if new.descripcion is null or char_length(btrim(new.descripcion)) = 0 then
    raise exception 'Describe el riesgo o alerta' using errcode = 'PT400';
  end if;
  if new.orden is null then
    new.orden := coalesce((select max(orden) from riesgos where mejora_id = new.mejora_id), -1) + 1;
  end if;
  return new;
end;
$$;

create trigger fases_catalogo_fijo
  before update or delete on public.fases_catalogo
  for each row execute function interno.catalogo_fijo();

create trigger mejoras_antes_de_actualizar
  before update on public.mejoras
  for each row execute function interno.mejoras_antes_de_actualizar();

create trigger fases_no_borrar
  before delete on public.fases
  for each row execute function interno.fases_no_borrar();

create trigger fases_antes_de_actualizar
  before update on public.fases
  for each row execute function interno.fases_antes_de_actualizar();

create trigger fases_tocar
  after insert or update or delete on public.fases
  for each row execute function interno.tocar_desde_hijo();

create trigger tareas_antes_de_escribir
  before insert or update on public.tareas
  for each row execute function interno.tareas_antes_de_escribir();

create trigger tareas_tocar
  after insert or update or delete on public.tareas
  for each row execute function interno.tocar_desde_hijo();

create trigger columnas_antes_de_escribir
  before insert or update on public.columnas
  for each row execute function interno.columnas_antes_de_escribir();

create trigger columnas_despues
  after insert or update or delete on public.columnas
  for each row execute function interno.columnas_despues();

create trigger valores_misma_mejora
  before insert or update on public.valores
  for each row execute function interno.valores_misma_mejora();

create trigger valores_tocar
  after insert or update or delete on public.valores
  for each row execute function interno.tocar_desde_hijo();

create trigger riesgos_antes_de_insertar
  before insert on public.riesgos
  for each row execute function interno.riesgos_antes_de_insertar();

create trigger riesgos_tocar
  after insert or update or delete on public.riesgos
  for each row execute function interno.tocar_desde_hijo();

-- ---------------------------------------------------------------------------
-- RLS: herramienta interna sin login. anon y authenticated pueden leer y
-- escribir todo. No desactivar RLS; al agregar Supabase Auth, reemplazar
-- estas políticas por reglas por usuario.
-- ---------------------------------------------------------------------------

do $$
declare
  tabla text;
begin
  foreach tabla in array array[
    'fases_catalogo', 'mejoras', 'fases', 'tareas', 'columnas', 'valores', 'riesgos'
  ]
  loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format(
      'create policy acceso_interno on public.%I for all to anon, authenticated using (true) with check (true)',
      tabla
    );
  end loop;
end $$;

comment on policy acceso_interno on public.mejoras is
  'Acceso total para anon y authenticated. Herramienta interna; sustituir al activar Auth.';

grant select, insert, update, delete on
  public.fases_catalogo,
  public.mejoras,
  public.fases,
  public.tareas,
  public.columnas,
  public.valores,
  public.riesgos
to anon, authenticated, service_role;

grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema interno to anon, authenticated, service_role;

insert into public.fases_catalogo (numero, nombre, descripcion) values
  (1, 'Objetivo y valor', 'Qué problema resuelve y cómo medimos el éxito'),
  (2, 'Diseño y estandarización', 'Cómo debe operar la solución'),
  (3, 'Habilitación y documentación', 'Qué debe estar listo para ejecutar'),
  (4, 'Implementación y validación', 'Qué ya fue probado y aceptado'),
  (5, 'Adopción y transición', 'Qué tan preparada está la operación'),
  (6, 'Resultados y estabilización', 'Qué resultados genera y cómo se sostiene')
on conflict (numero) do update
  set nombre = excluded.nombre,
      descripcion = excluded.descripcion;
