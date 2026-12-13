-- Conexão com a Meta (Facebook e Instagram), no modelo "cada cliente conecta a própria conta".
-- A equipe (ou o próprio cliente, por um link) entra pelo login do Facebook ou do Instagram; a função
-- meta-oauth troca o código por chaves de acesso e guarda as contas encontradas num pedido temporário;
-- a pessoa escolhe quais contas são deste cliente e só então elas viram conexões.
-- As chaves de acesso ficam em tabelas que nenhuma tela lê: só o servidor (função e SQL interno) usa.
-- Para desfazer: drop das 4 tabelas e das 6 funções abaixo.

-- 1. Pedidos de conexão (o "state" do login). Vivem 30 minutos.
create table if not exists public.meta_oauth_estados (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references public.clientes(id) on delete cascade,
  via text not null check (via in ('facebook','instagram')),
  pelo_cliente boolean not null default false,
  retorno text not null default '/',
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 minutes',
  status text not null default 'aberto' check (status in ('aberto','autorizado','concluido','erro')),
  erro text,
  contas jsonb not null default '[]'::jsonb,   -- contas encontradas (sem chaves)
  tokens jsonb not null default '{}'::jsonb    -- chaves por conta, só até a escolha
);
create index if not exists meta_oauth_estados_cliente_idx on public.meta_oauth_estados (cliente_id);
alter table public.meta_oauth_estados enable row level security;
revoke all on public.meta_oauth_estados from anon, authenticated;

-- 2. Contas conectadas (o que a tela mostra)
create table if not exists public.meta_conexoes (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references public.clientes(id) on delete cascade,
  rede text not null check (rede in ('instagram','facebook')),
  via text not null check (via in ('facebook','instagram')),
  conta_id text not null,
  nome text,
  usuario text,
  foto_url text,
  pagina_id text,
  status text not null default 'ativa' check (status in ('ativa','expirada','desconectada','erro')),
  token_expira_em timestamptz,
  conectado_por uuid,
  pelo_cliente boolean not null default false,
  conectado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (cliente_id, rede, conta_id)
);
create index if not exists meta_conexoes_cliente_idx on public.meta_conexoes (cliente_id);
alter table public.meta_conexoes enable row level security;
create policy "equipe le conexoes" on public.meta_conexoes for select to authenticated using (public.acesso('clientes'));

-- 3. Chaves de acesso (nenhuma regra de leitura: só o servidor)
create table if not exists public.meta_tokens (
  conexao_id uuid primary key references public.meta_conexoes(id) on delete cascade,
  token text not null,
  atualizado_em timestamptz not null default now()
);
alter table public.meta_tokens enable row level security;
revoke all on public.meta_tokens from anon, authenticated;

-- 4. Histórico de conexões
create table if not exists public.meta_historico (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null references public.clientes(id) on delete cascade,
  rede text,
  conta text,
  evento text not null check (evento in ('conectado','reconectado','desconectado','expirou','renovado','erro')),
  detalhe text,
  por uuid,
  pelo_cliente boolean not null default false,
  em timestamptz not null default now()
);
create index if not exists meta_historico_cliente_idx on public.meta_historico (cliente_id, em desc);
alter table public.meta_historico enable row level security;
create policy "equipe le historico" on public.meta_historico for select to authenticated using (public.acesso('clientes'));

do $$ begin
  begin alter publication supabase_realtime add table public.meta_conexoes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.meta_historico; exception when others then null; end;
end $$;

-- Quem pode mexer nas conexões deste cliente: equipe com "clientes: editar", ou o cliente pelo link do portal.
create or replace function public._meta_pode(p_cliente text, p_portal uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_portal is null then public.acesso('clientes', true)
    else exists(select 1 from public.portal_acessos a where a.token = p_portal and a.ativo and a.cliente_id = p_cliente)
  end;
$$;

-- Começa uma conexão: devolve o id do pedido; a tela manda o navegador para a função meta-oauth.
create or replace function public.meta_iniciar(p_cliente text, p_via text, p_retorno text default null, p_portal uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if p_via not in ('facebook','instagram') then raise exception 'via_invalida'; end if;
  if not public._meta_pode(p_cliente, p_portal) then raise exception 'sem_permissao'; end if;
  delete from public.meta_oauth_estados where expira_em < now() - interval '1 day';
  insert into public.meta_oauth_estados (cliente_id, via, pelo_cliente, retorno)
  values (p_cliente, p_via, p_portal is not null,
          case when p_retorno like '/%' and p_retorno not like '//%' then p_retorno else '/' end)
  returning id into v;
  return v;
end $$;

-- Mostra as contas que o login encontrou (sem as chaves), para a pessoa escolher.
create or replace function public.meta_candidatas(p_estado uuid, p_portal uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e public.meta_oauth_estados;
begin
  select * into e from public.meta_oauth_estados where id = p_estado;
  if e.id is null or not public._meta_pode(e.cliente_id, p_portal) then return null; end if;
  return jsonb_build_object(
    'cliente_id', e.cliente_id,
    'cliente', (select c.data->>'nome' from public.clientes c where c.id = e.cliente_id),
    'via', e.via,
    'status', case when e.status = 'autorizado' and e.expira_em < now() then 'expirado' else e.status end,
    'erro', e.erro,
    'contas', coalesce((
      select jsonb_agg(x || jsonb_build_object('ja_ligada', exists(
        select 1 from public.meta_conexoes m where m.cliente_id = e.cliente_id and m.rede = x->>'rede'
          and m.conta_id = x->>'conta_id' and m.status = 'ativa')))
      from jsonb_array_elements(e.contas) x), '[]'::jsonb));
end $$;

-- Liga as contas escolhidas a este cliente e descarta as chaves das que não foram escolhidas.
create or replace function public.meta_confirmar(p_estado uuid, p_ids text[], p_portal uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare e public.meta_oauth_estados; x jsonb; cid uuid; tok text; n int := 0; existia boolean;
begin
  select * into e from public.meta_oauth_estados where id = p_estado for update;
  if e.id is null or not public._meta_pode(e.cliente_id, p_portal) then raise exception 'sem_permissao'; end if;
  if e.status <> 'autorizado' or e.expira_em < now() then raise exception 'pedido_expirado'; end if;
  for x in select * from jsonb_array_elements(e.contas) loop
    continue when not (x->>'id' = any(p_ids));
    tok := e.tokens->>(x->>'id');
    continue when tok is null;
    select true into existia from public.meta_conexoes
     where cliente_id = e.cliente_id and rede = x->>'rede' and conta_id = x->>'conta_id';
    insert into public.meta_conexoes (cliente_id, rede, via, conta_id, nome, usuario, foto_url, pagina_id, status,
                                      token_expira_em, conectado_por, pelo_cliente, conectado_em, atualizado_em)
    values (e.cliente_id, x->>'rede', e.via, x->>'conta_id', x->>'nome', x->>'usuario', x->>'foto', x->>'pagina_id', 'ativa',
            nullif(x->>'expira_em','')::timestamptz, case when p_portal is null then auth.uid() end, p_portal is not null, now(), now())
    on conflict (cliente_id, rede, conta_id) do update set
      via = excluded.via, nome = excluded.nome, usuario = excluded.usuario, foto_url = excluded.foto_url,
      pagina_id = excluded.pagina_id, status = 'ativa', token_expira_em = excluded.token_expira_em,
      conectado_por = excluded.conectado_por, pelo_cliente = excluded.pelo_cliente, conectado_em = now(), atualizado_em = now()
    returning id into cid;
    insert into public.meta_tokens (conexao_id, token, atualizado_em) values (cid, tok, now())
    on conflict (conexao_id) do update set token = excluded.token, atualizado_em = now();
    insert into public.meta_historico (cliente_id, rede, conta, evento, detalhe, por, pelo_cliente)
    values (e.cliente_id, x->>'rede', coalesce(nullif(x->>'usuario','') , x->>'nome'),
            case when coalesce(existia, false) then 'reconectado' else 'conectado' end,
            'via ' || initcap(e.via), case when p_portal is null then auth.uid() end, p_portal is not null);
    existia := null;
    n := n + 1;
  end loop;
  update public.meta_oauth_estados set status = 'concluido', tokens = '{}'::jsonb where id = e.id;
  return n;
end $$;

-- Desconecta: apaga a chave na hora e registra no histórico.
create or replace function public.meta_desconectar(p_conexao uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.meta_conexoes;
begin
  select * into m from public.meta_conexoes where id = p_conexao;
  if m.id is null then raise exception 'conexao_nao_encontrada'; end if;
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  delete from public.meta_tokens where conexao_id = m.id;
  update public.meta_conexoes set status = 'desconectada', atualizado_em = now() where id = m.id;
  insert into public.meta_historico (cliente_id, rede, conta, evento, por)
  values (m.cliente_id, m.rede, coalesce(m.usuario, m.nome), 'desconectado', auth.uid());
end $$;

-- Para a página pública /conectar/:token: nome do cliente e o que já está conectado (sem chaves).
create or replace function public.meta_conectar_dados(p_portal uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text;
begin
  select cliente_id into cid from public.portal_acessos where token = p_portal and ativo;
  if cid is null then return null; end if;
  return jsonb_build_object(
    'cliente', (select jsonb_build_object('id', c.id, 'nome', c.data->>'nome', 'fotoId', c.data->>'fotoId')
                  from public.clientes c where c.id = cid and not coalesce((c.data->>'excluido')::boolean, false)),
    'conexoes', coalesce((select jsonb_agg(jsonb_build_object('rede', m.rede, 'nome', m.nome, 'usuario', m.usuario,
                  'status', m.status, 'conectado_em', m.conectado_em) order by m.rede)
                from public.meta_conexoes m where m.cliente_id = cid and m.status <> 'desconectada'), '[]'::jsonb));
end $$;

revoke execute on function public._meta_pode(text, uuid) from public, anon, authenticated;
revoke execute on function public.meta_iniciar(text, text, text, uuid) from public;
revoke execute on function public.meta_candidatas(uuid, uuid) from public;
revoke execute on function public.meta_confirmar(uuid, text[], uuid) from public;
revoke execute on function public.meta_desconectar(uuid) from public, anon;
revoke execute on function public.meta_conectar_dados(uuid) from public;
grant execute on function public.meta_iniciar(text, text, text, uuid) to anon, authenticated;
grant execute on function public.meta_candidatas(uuid, uuid) to anon, authenticated;
grant execute on function public.meta_confirmar(uuid, text[], uuid) to anon, authenticated;
grant execute on function public.meta_desconectar(uuid) to authenticated;
grant execute on function public.meta_conectar_dados(uuid) to anon, authenticated;
