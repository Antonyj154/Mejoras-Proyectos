-- ════════════════════════════════════════════════════════════════════════════
-- Gestión de Mejoras y Proyectos · Migración 2
--   · Fases parametrizables por mejora/proyecto (nombre, descripción y orden propios).
--   · Tipo de mejora/proyecto (plantilla usada al crearla).
--   · Columnas de gestión: avance real por tarea (el esperado y la desviación se calculan).
--   · Nuevos tipos de columna: moneda, número (con decimales configurables) y usuario.
-- Script idempotente. Debe ejecutarse DESPUÉS de 20261210000000_esquema_inicial.sql.
-- ════════════════════════════════════════════════════════════════════════════

-- ───────────── Mejoras / proyectos ─────────────
alter table mejoras add column if not exists tipo text not null default 'mejora';
alter table mejoras add column if not exists columnas_gestion boolean not null default false;
alter table mejoras drop constraint if exists mejoras_tipo_check;
alter table mejoras add constraint mejoras_tipo_check check (tipo in ('mejora', 'proyecto', 'seguimiento', 'blanco'));

-- ───────────── Fases propias de cada mejora ─────────────
alter table fases add column if not exists nombre text;
alter table fases add column if not exists descripcion text not null default '';
alter table fases add column if not exists orden integer;

do $$ begin
  -- Datos de la versión anterior: las 6 fases fijas toman nombre y descripción del catálogo.
  if exists (select 1 from information_schema.columns
             where table_schema = current_schema() and table_name = 'fases' and column_name = 'numero') then
    update fases f set nombre = c.nombre, descripcion = c.descripcion, orden = f.numero - 1
      from fases_catalogo c where c.numero = f.numero and f.nombre is null;
    alter table fases drop column numero; -- elimina también su UNIQUE y la FK al catálogo
  end if;
end $$;

update fases set nombre = 'Fase' where nombre is null or length(trim(nombre)) = 0;
update fases set orden = 0 where orden is null;
alter table fases alter column nombre set not null;
alter table fases alter column orden set not null;
alter table fases alter column orden set default 0;
alter table fases drop constraint if exists fases_nombre_check;
alter table fases add constraint fases_nombre_check check (length(trim(nombre)) > 0);
create index if not exists idx_fases_mejora on fases(mejora_id, orden);

-- Las fases ahora se pueden eliminar (sus tareas se eliminan en cascada).
drop trigger if exists fases_no_borrar on fases;
drop function if exists mgi_fases_no_borrar();
drop table if exists fases_catalogo;

-- ───────────── Columnas de gestión ─────────────
alter table tareas add column if not exists avance_real smallint;
alter table tareas drop constraint if exists tareas_avance_real_check;
alter table tareas add constraint tareas_avance_real_check check (avance_real is null or avance_real between 0 and 100);

-- ───────────── Nuevos tipos de columna ─────────────
alter table columnas add column if not exists decimales smallint;
alter table columnas drop constraint if exists columnas_decimales_check;
alter table columnas add constraint columnas_decimales_check check (decimales is null or decimales between 0 and 4);
alter table columnas drop constraint if exists columnas_tipo_check;
alter table columnas add constraint columnas_tipo_check
  check (tipo in ('texto', 'fecha', 'duracion', 'lista', 'check', 'porcentaje', 'moneda', 'numero', 'usuario'));

-- ───────────── Seguridad para Supabase (se mantiene en todas las tablas) ─────────────
do $$
declare t text;
begin
  foreach t in array array['usuarios','sesiones','mejoras','mejora_miembros','fases','tareas','columnas','valores','riesgos'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table %I from authenticated', t);
    end if;
  end loop;
end $$;
