/** Crea los roles anon y authenticated, como en Supabase, para probar el REVOKE de las migraciones. */
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Falta TEST_DATABASE_URL');
const cliente = new pg.Client({ connectionString: url });
await cliente.connect();
await cliente.query(`do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$`);
await cliente.end();
