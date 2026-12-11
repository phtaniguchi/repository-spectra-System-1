
-- Perfis da equipe
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  papel text not null default 'pendente' check (papel in ('admin','equipe','pendente')),
  criado_em timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_team() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and papel in ('admin','equipe'));
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and papel = 'admin');
$$;

-- Primeiro usuário vira admin; os seguintes ficam pendentes até o admin aprovar
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, nome, email, papel)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)), new.email,
          case when exists(select 1 from public.profiles where papel='admin') then 'pendente' else 'admin' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create policy "perfil: proprio ou equipe le" on public.profiles for select to authenticated using (id = auth.uid() or public.is_team());
create policy "perfil: admin altera" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "perfil: proprio nome" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and papel = (select p.papel from public.profiles p where p.id = auth.uid()));
create policy "perfil: admin remove" on public.profiles for delete to authenticated using (public.is_admin() and id <> auth.uid());

-- Tabelas de documentos (dados em jsonb, colunas geradas para filtro)
create table public.oportunidades (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now());
create table public.clientes (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now());
create table public.posts (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now(),
  cliente_id text generated always as (data->>'clienteId') stored,
  mes text generated always as (data->>'mes') stored,
  status text generated always as (data->>'status') stored);
create table public.post_conversa (id text primary key, post_id text not null references public.posts(id) on delete cascade, data jsonb not null default '{}', atualizado_em timestamptz not null default now());
create table public.criativo (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now(),
  cliente_id text generated always as (data->>'clienteId') stored);
create table public.arquivos (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now(),
  cliente_id text generated always as (data->>'clienteId') stored);
create table public.mensagens (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now(),
  cliente_id text generated always as (data->>'clienteId') stored);
create table public.briefings (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now());
create table public.config (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now());
create table public.atividades (id text primary key, data jsonb not null default '{}', atualizado_em timestamptz not null default now(),
  em text generated always as (data->>'em') stored);

create index on public.posts(cliente_id); create index on public.posts(mes);
create index on public.post_conversa(post_id);
create index on public.criativo(cliente_id); create index on public.arquivos(cliente_id); create index on public.mensagens(cliente_id);
create index on public.atividades(em);

do $$ declare t text; begin
  foreach t in array array['oportunidades','clientes','posts','post_conversa','criativo','arquivos','mensagens','briefings','config','atividades'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "equipe acessa" on public.%I for all to authenticated using (public.is_team()) with check (public.is_team())', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;
alter publication supabase_realtime add table public.profiles;

-- Merge raso de um documento (respeita RLS)
create or replace function public.merge_doc(p_table text, p_id text, p_patch jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  if p_table not in ('oportunidades','clientes','posts','post_conversa','criativo','arquivos','mensagens','briefings','config','atividades') then
    raise exception 'tabela invalida';
  end if;
  execute format('update public.%I set data = data || $1, atualizado_em = now() where id = $2', p_table) using p_patch, p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'documento nao encontrado' using errcode = 'P0002'; end if;
end $$;

-- Portal do cliente: acesso por link com token
create table public.portal_acessos (
  cliente_id text primary key references public.clientes(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.portal_acessos enable row level security;
create policy "equipe acessa" on public.portal_acessos for all to authenticated using (public.is_team()) with check (public.is_team());

create or replace function public.portal_dados(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid text; c jsonb;
begin
  select cliente_id into cid from public.portal_acessos where token = p_token and ativo;
  if cid is null then return null; end if;
  select data into c from public.clientes where id = cid;
  if c is null or coalesce((c->>'excluido')::boolean,false) then return null; end if;
  return jsonb_build_object(
    'cliente', jsonb_build_object('id', cid, 'nome', c->>'nome', 'segmento', c->>'segmento', 'handle', c->>'handle', 'fotoId', c->>'fotoId', 'cor', c->>'cor'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.data->>'titulo', 'data', p.data->>'data', 'hora', p.data->>'hora', 'mes', p.data->>'mes',
        'formato', p.data->>'formato', 'status', p.data->>'status', 'veiculacao', p.data->>'veiculacao', 'etapas', p.data->'etapas',
        'conversa', coalesce((select jsonb_agg(jsonb_build_object('texto', m.data->>'texto', 'lado', m.data->>'lado', 'em', m.data->>'em') order by m.data->>'em')
                   from public.post_conversa m where m.post_id = p.id), '[]'::jsonb)))
      from public.posts p where p.cliente_id = cid and p.status <> 'Rascunho'), '[]'::jsonb),
    'ideias', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.data->>'tipo', 'titulo', i.data->>'titulo', 'texto', i.data->>'texto', 'url', i.data->>'url', 'arquivos', i.data->'arquivos', 'em', i.data->>'em'))
      from public.criativo i where i.cliente_id = cid and coalesce((i.data->>'portal')::boolean,false)), '[]'::jsonb),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.data->>'nome', 'assetId', a.data->>'assetId', 'url', a.data->>'url', 'tipo', a.data->>'tipo', 'tamanho', a.data->'tamanho', 'em', a.data->>'em', 'pasta', a.data->>'pasta'))
      from public.arquivos a where a.cliente_id = cid and coalesce((a.data->>'portal')::boolean,false)), '[]'::jsonb)
  );
end $$;

create or replace function public.portal_responder(p_token uuid, p_post_id text, p_acao text, p_nota text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid text; et jsonb; novo text; k text;
begin
  select cliente_id into cid from public.portal_acessos where token = p_token and ativo;
  if cid is null then raise exception 'acesso invalido'; end if;
  select data->'etapas' into et from public.posts where id = p_post_id and cliente_id = cid and status <> 'Rascunho';
  if et is null then raise exception 'conteudo nao encontrado'; end if;
  if p_acao = 'aprovar' then novo := 'Aprovado'; elsif p_acao = 'ajuste' then novo := 'Ajuste';
  elsif p_acao = 'comentar' then novo := null; else raise exception 'acao invalida'; end if;
  if novo is not null then
    foreach k in array array['tema','roteiro','direcao','midia','legenda'] loop
      et := jsonb_set(et, array[k,'status'], to_jsonb(novo), true);
    end loop;
    update public.posts set data = data || jsonb_build_object('etapas', et, 'status', novo, 'atualizadoEm', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), atualizado_em = now() where id = p_post_id;
  end if;
  if coalesce(trim(p_nota),'') <> '' or novo is not null then
    insert into public.post_conversa(id, post_id, data) values (replace(gen_random_uuid()::text,'-',''), p_post_id,
      jsonb_build_object('texto', coalesce(nullif(trim(p_nota),''), case when novo='Aprovado' then 'Aprovado pelo cliente.' else 'Pedido de ajuste.' end),
        'lado','cliente','por',null,'em', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
    insert into public.atividades(id, data) values (replace(gen_random_uuid()::text,'-',''), jsonb_build_object('oppId', null, 'clienteId', cid,
      'nome', (select data->>'nome' from public.clientes where id = cid), 'tipo','portal',
      'texto', case when novo='Aprovado' then 'cliente aprovou um conteúdo pelo portal' when novo='Ajuste' then 'cliente pediu ajuste pelo portal' else 'cliente comentou no portal' end,
      'por', null, 'em', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  end if;
  return jsonb_build_object('ok', true, 'status', novo);
end $$;

revoke all on function public.portal_dados(uuid) from public;
revoke all on function public.portal_responder(uuid, text, text, text) from public;
grant execute on function public.portal_dados(uuid) to anon, authenticated;
grant execute on function public.portal_responder(uuid, text, text, text) to anon, authenticated;
revoke all on function public.merge_doc(text,text,jsonb) from public, anon;
grant execute on function public.merge_doc(text,text,jsonb) to authenticated;

-- Armazenamento de mídias (leitura pública por URL; envio só da equipe)
insert into storage.buckets (id, name, public, file_size_limit) values ('midias','midias', true, 104857600) on conflict (id) do nothing;
create policy "midias: equipe envia" on storage.objects for insert to authenticated with check (bucket_id = 'midias' and public.is_team());
create policy "midias: equipe altera" on storage.objects for update to authenticated using (bucket_id = 'midias' and public.is_team());
create policy "midias: equipe remove" on storage.objects for delete to authenticated using (bucket_id = 'midias' and public.is_team());
