-- Perfis: permissões por área e suspensão
alter table public.profiles add column if not exists permissoes jsonb;
alter table public.profiles add column if not exists suspenso boolean not null default false;

create or replace function public.is_team()
 returns boolean language sql stable security definer set search_path to 'public'
as $$ select exists(select 1 from public.profiles where id = auth.uid() and papel in ('admin','equipe') and not suspenso); $$;

-- briefings passa a ter cliente_id gerado, como as demais
alter table public.briefings add column if not exists cliente_id text generated always as (data ->> 'clienteId') stored;

-- Novas tabelas de documento (mesmo formato das existentes)
do $$
declare t text;
begin
  foreach t in array array['tarefas','grupos_tarefa','pessoas','pedidos_video','datas_estrategicas','kits_visuais','analises','captacoes','notificacoes'] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      data jsonb not null default ''{}''::jsonb,
      atualizado_em timestamptz not null default now(),
      cliente_id text generated always as (data ->> ''clienteId'') stored)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipe acessa" on public.%I', t);
    execute format('create policy "equipe acessa" on public.%I for all to authenticated using (is_team()) with check (is_team())', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

create index if not exists posts_cliente_idx on public.posts (cliente_id);
create index if not exists criativo_cliente_idx on public.criativo (cliente_id);
create index if not exists arquivos_cliente_idx on public.arquivos (cliente_id);
create index if not exists mensagens_cliente_idx on public.mensagens (cliente_id);
create index if not exists briefings_cliente_idx on public.briefings (cliente_id);

create or replace function public.merge_doc(p_table text, p_id text, p_patch jsonb)
 returns void language plpgsql set search_path to 'public'
as $$
declare n int;
begin
  if p_table not in ('oportunidades','clientes','posts','post_conversa','criativo','arquivos','mensagens','briefings','config','atividades',
                     'tarefas','grupos_tarefa','pessoas','pedidos_video','datas_estrategicas','kits_visuais','analises','captacoes','notificacoes') then
    raise exception 'tabela invalida';
  end if;
  execute format('update public.%I set data = data || $1, atualizado_em = now() where id = $2', p_table) using p_patch, p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'documento nao encontrado' using errcode = 'P0002'; end if;
end $$;
