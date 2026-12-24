// Banco local (PGlite) com as peças do Supabase que as migrações usam e todas elas aplicadas em ordem.
// Copie para uma pasta com `npm i @electric-sql/pglite`, junto do teste que o importa.
import { PGlite } from "@electric-sql/pglite"; import fs from "fs";
export const db = new PGlite(); export const q = async (s,p)=> (await db.query(s,p)).rows;
const dir=process.argv[2]; 
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage; create schema cron; create schema vault; create schema net; create schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
grant usage on schema auth, storage, extensions to anon, authenticated, service_role;
create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid,metadata jsonb,created_at timestamptz default now()); alter table storage.objects enable row level security; grant all on storage.objects to authenticated,anon;
create table cron.job(jobid serial,jobname text); create function cron.unschedule(int) returns bool language sql as 'select true'; create function cron.unschedule(text) returns bool language sql as 'select true'; create function cron.schedule(text,text,text) returns int language sql as 'select 1';
create table vault.decrypted_secrets(name text, decrypted_secret text); create table vault.secrets(id uuid default gen_random_uuid(), name text, secret text); create function vault.create_secret(text,text default null,text default null) returns uuid language sql as 'select gen_random_uuid()';
create function net.http_post(url text,headers jsonb default null,body jsonb default null,timeout_milliseconds int default 1) returns int language sql as 'select 1';
create function extensions.digest(text,text) returns bytea language sql as 'select sha256(convert_to($1,''UTF8''))'; create function extensions.gen_random_bytes(int) returns bytea language sql as 'select substring(sha256(gen_random_uuid()::text::bytea) for $1)';
create publication supabase_realtime;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon,authenticated,service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role; grant usage on schema public to anon,authenticated,service_role;`);
for (const f of fs.readdirSync(dir).filter(f=>f.endsWith(".sql")).sort()) {
  const s=fs.readFileSync(dir+"/"+f,"utf8").replace(/create extension[^;]*;/gi,"");
  try { await db.exec(s) } catch(e){ console.log("FALHOU",f,e.message); process.exit(1) }
}
