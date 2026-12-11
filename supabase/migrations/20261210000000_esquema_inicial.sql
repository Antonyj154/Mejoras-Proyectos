-- ════════════════════════════════════════════════════════════════════════════
-- Portal de Gestión de Mejoras (MGI) · Esquema inicial
-- PostgreSQL 15+ (Supabase). Script idempotente: puede ejecutarse más de una vez.
--
--   usuarios 1─N sesiones
--   usuarios N─M mejoras  → mejora_miembros (rol en la mejora)
--   mejoras  1─6 fases 1─N tareas 1─N valores N─1 columnas N─1 mejoras
--   mejoras  1─N riesgos
--   fases_catalogo: nombres/descripciones fijas de las 6 fases
--
-- Seguridad: la aplicación accede con el rol de base de datos del servidor (no con
-- la API pública de Supabase). Todas las tablas tienen RLS activado y SIN políticas,
-- y se revocan permisos a los roles anon/authenticated: la API REST de Supabase no
-- puede leer ni escribir estos datos.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists fases_catalogo (
  numero       integer primary key check (numero between 1 and 6),
  nombre       text not null,
  descripcion  text not null
);

insert into fases_catalogo (numero, nombre, descripcion) values
  (1, 'Objetivo y valor', 'Qué problema resuelve y cómo medimos el éxito'),
  (2, 'Diseño y estandarización', 'Cómo debe operar la solución'),
  (3, 'Habilitación y documentación', 'Qué debe estar listo para ejecutar'),
  (4, 'Implementación y validación', 'Qué ya fue probado y aceptado'),
  (5, 'Adopción y transición', 'Qué tan preparada está la operación'),
  (6, 'Resultados y estabilización', 'Qué resultados genera y cómo se sostiene')
on conflict (numero) do update set nombre = excluded.nombre, descripcion = excluded.descripcion;

-- ───────────── Usuarios y sesiones ─────────────
create table if not exists usuarios (
  id                  integer generated always as identity primary key,
  usuario             text not null unique check (usuario ~ '^[a-z0-9]+$'),
  primer_nombre       text not null check (length(trim(primer_nombre)) > 0),
  segundo_nombre      text not null default '',
  primer_apellido     text not null check (length(trim(primer_apellido)) > 0),
  segundo_apellido    text not null check (length(trim(segundo_apellido)) > 0),
  clave_hash          text not null,
  debe_cambiar_clave  boolean not null default true,
  -- null = pendiente de asignación de rol por el administrador
  rol                 text check (rol in ('administrador', 'responsable', 'colaborador', 'observador')),
  activo              boolean not null default true,
  creado_por          integer references usuarios(id) on delete set null,
  ultimo_acceso       timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists sesiones (
  token_hash  text primary key,
  usuario_id  integer not null references usuarios(id) on delete cascade,
  expira      timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists idx_sesiones_usuario on sesiones(usuario_id);
create index if not exists idx_sesiones_expira on sesiones(expira);

-- ───────────── Mejoras ─────────────
create table if not exists mejoras (
  id                      integer generated always as identity primary key,
  nombre                  text not null check (length(trim(nombre)) > 0),
  responsable             text not null default '',
  dueno_proceso           text not null default '',
  fecha_corte             date,
  objetivo                text not null default '',
  indicador_exito         text not null default '',
  estado                  text not null default 'en_diseno'
                          check (estado in ('en_diseno', 'en_implementacion', 'estabilizada')),
  criterio_exito          text not null default '',
  columna_responsable_id  integer,
  creado_por              integer references usuarios(id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create table if not exists mejora_miembros (
  mejora_id   integer not null references mejoras(id) on delete cascade,
  usuario_id  integer not null references usuarios(id) on delete cascade,
  rol         text not null check (rol in ('responsable', 'colaborador', 'observador')),
  created_at  timestamptz not null default now(),
  primary key (mejora_id, usuario_id)
);
create index if not exists idx_miembros_usuario on mejora_miembros(usuario_id);

create table if not exists fases (
  id                   integer generated always as identity primary key,
  mejora_id            integer not null references mejoras(id) on delete cascade,
  numero               integer not null references fases_catalogo(numero),
  evidencia_avance     text not null default '',
  factor_clave_exito   text not null default '',
  unique (mejora_id, numero)
);

create table if not exists tareas (
  id            integer generated always as identity primary key,
  fase_id       integer not null references fases(id) on delete cascade,
  nombre        text not null check (length(trim(nombre)) > 0),
  estado        text not null default 'pendiente'
                check (estado in ('pendiente', 'en_curso', 'bloqueada', 'lista')),
  fecha_inicio  date,
  fecha_fin     date,
  orden         integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (fecha_inicio is null or fecha_fin is null or fecha_fin >= fecha_inicio)
);
create index if not exists idx_tareas_fase on tareas(fase_id, orden);

create table if not exists columnas (
  id         integer generated always as identity primary key,
  mejora_id  integer not null references mejoras(id) on delete cascade,
  nombre     text not null check (length(trim(nombre)) > 0),
  tipo       text not null check (tipo in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje')),
  opciones   jsonb not null default '[]'::jsonb,
  orden      integer not null default 0
);
create index if not exists idx_columnas_mejora on columnas(mejora_id, orden);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mejoras_columna_responsable_fk') then
    alter table mejoras add constraint mejoras_columna_responsable_fk
      foreign key (columna_responsable_id) references columnas(id) on delete set null;
  end if;
end $$;

create table if not exists valores (
  tarea_id    integer not null references tareas(id) on delete cascade,
  columna_id  integer not null references columnas(id) on delete cascade,
  valor       text,
  primary key (tarea_id, columna_id)
);
create index if not exists idx_valores_columna on valores(columna_id);

create table if not exists riesgos (
  id           integer generated always as identity primary key,
  mejora_id    integer not null references mejoras(id) on delete cascade,
  descripcion  text not null check (length(trim(descripcion)) > 0),
  resuelto     boolean not null default false,
  orden        integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists idx_riesgos_mejora on riesgos(mejora_id, orden);

-- ───────────── Reglas de integridad ─────────────
-- Las fases solo se eliminan junto con su mejora.
create or replace function mgi_fases_no_borrar() returns trigger language plpgsql as $$
begin
  if exists (select 1 from mejoras where id = old.mejora_id) then
    raise exception 'Las fases no pueden eliminarse';
  end if;
  return old;
end $$;
drop trigger if exists fases_no_borrar on fases;
create trigger fases_no_borrar before delete on fases for each row execute function mgi_fases_no_borrar();

-- Una tarea solo puede tener valores de columnas de su misma mejora.
create or replace function mgi_valores_misma_mejora() returns trigger language plpgsql as $$
begin
  if (select f.mejora_id from tareas t join fases f on f.id = t.fase_id where t.id = new.tarea_id)
     is distinct from (select mejora_id from columnas where id = new.columna_id) then
    raise exception 'La columna no pertenece a la mejora de la tarea';
  end if;
  return new;
end $$;
drop trigger if exists valores_misma_mejora on valores;
create trigger valores_misma_mejora before insert or update on valores
  for each row execute function mgi_valores_misma_mejora();

-- ───────────── Seguridad para Supabase ─────────────
do $$
declare t text;
begin
  foreach t in array array['fases_catalogo','usuarios','sesiones','mejoras','mejora_miembros','fases','tareas','columnas','valores','riesgos'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table %I from authenticated', t);
    end if;
  end loop;
end $$;
