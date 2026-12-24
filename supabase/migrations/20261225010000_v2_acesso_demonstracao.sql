-- Acesso de demonstração (análise do app pela Meta): vê e usa só um cliente fictício.
-- O papel "demonstracao" não é admin nem equipe, então is_team(), is_admin() e acesso() negam tudo por padrão.
-- As únicas portas são as deste arquivo, e todas passam por _demo_cliente(), que só devolve um cliente marcado como fictício.

-- 1. O papel e a ligação com o cliente fictício
alter table public.profiles drop constraint if exists profiles_papel_check;
alter table public.profiles add constraint profiles_papel_check check (papel in ('admin', 'equipe', 'pendente', 'demonstracao'));

create table if not exists public.demo_acessos (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  cliente_id text not null references public.clientes(id) on delete cascade,
  expira_em timestamptz not null default now() + interval '60 days',
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
alter table public.demo_acessos enable row level security;
revoke all on public.demo_acessos from anon, authenticated;
grant select on public.demo_acessos to authenticated;
drop policy if exists "demo: admin le" on public.demo_acessos;
create policy "demo: admin le" on public.demo_acessos for select to authenticated using (public.is_admin());

create or replace function public._demo_cliente()
returns text language sql stable security definer set search_path = public as $$
  select d.cliente_id from public.demo_acessos d
    join public.profiles p on p.id = d.user_id and p.papel = 'demonstracao' and not p.suspenso
    join public.clientes c on c.id = d.cliente_id and c.data->>'demonstracao' = 'true' and coalesce(c.data->>'excluido', 'false') <> 'true'
   where d.user_id = auth.uid() and d.expira_em > now();
$$;
revoke all on function public._demo_cliente() from public, anon;
grant execute on function public._demo_cliente() to authenticated;

-- 2. Quem pode mexer no próprio perfil: só o nome. Antes, a regra "proprio nome" deixava a pessoa trocar as próprias
--    permissões e tirar a própria suspensão. E um acesso de demonstração nunca vira equipe.
create or replace function public._perfil_protege()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.id, new.papel, new.email, new.suspenso, new.permissoes) is distinct from (old.id, old.papel, old.email, old.suspenso, old.permissoes) then
    raise exception 'sem_permissao'; end if;
  if old.papel = 'demonstracao' and new.papel in ('admin', 'equipe') then
    raise exception 'um acesso de demonstração não pode virar equipe; exclua e convide de novo'; end if;
  return new;
end $$;
revoke all on function public._perfil_protege() from public, anon, authenticated;
drop trigger if exists perfil_protege on public.profiles;
create trigger perfil_protege before update on public.profiles for each row execute function public._perfil_protege();

-- 3. O que a demonstração lê: só as linhas do cliente fictício. Nenhuma regra de escrita.
drop policy if exists "demo: ler" on public.clientes;
create policy "demo: ler" on public.clientes for select to authenticated using (id = (select public._demo_cliente()));
do $$ declare t text; begin
  foreach t in array array['posts', 'meta_conexoes', 'meta_historico', 'meta_metricas_diarias', 'meta_publicacoes', 'meta_envios'] loop
    execute format('drop policy if exists "demo: ler" on public.%I', t);
    execute format('create policy "demo: ler" on public.%I for select to authenticated using (cliente_id = (select public._demo_cliente()))', t);
  end loop;
end $$;

-- 4. Conectar e desconectar contas do cliente fictício
create or replace function public._meta_pode(p_cliente text, p_portal uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_portal is null then coalesce(public.acesso('clientes', true) or p_cliente = public._demo_cliente(), false)
    else exists(select 1 from public.portal_acessos a where a.token = p_portal and a.ativo and a.cliente_id = p_cliente)
  end;
$$;

create or replace function public.meta_desconectar(p_conexao uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.meta_conexoes;
begin
  select * into m from public.meta_conexoes where id = p_conexao;
  if m.id is null then raise exception 'conexao_nao_encontrada'; end if;
  if not public._meta_pode(m.cliente_id, null) then raise exception 'sem_permissao'; end if;
  delete from public.meta_tokens where conexao_id = m.id;
  update public.meta_conexoes set status = 'desconectada', atualizado_em = now() where id = m.id;
  insert into public.meta_historico (cliente_id, rede, conta, evento, por)
  values (m.cliente_id, m.rede, coalesce(m.usuario, m.nome), 'desconectado', auth.uid());
end $$;

-- 5. Escrever e publicar um post. As imagens são só as da lista do cliente fictício: a demonstração não envia arquivos.
create or replace function public.demo_salvar_post(p_id text, p_titulo text, p_legenda text, p_imagem text)
returns text language plpgsql security definer set search_path = public as $$
declare cid text := public._demo_cliente(); pid text := p_id; agora text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'); et jsonb;
begin
  if cid is null then raise exception 'sem_permissao'; end if;
  if coalesce(btrim(p_titulo), '') = '' or coalesce(btrim(p_legenda), '') = '' then raise exception 'escreva o título e a legenda'; end if;
  if length(p_titulo) > 120 or length(p_legenda) > 2200 then raise exception 'texto longo demais'; end if;
  if not exists (select 1 from public.clientes c, jsonb_array_elements_text(c.data->'demoImagens') i where c.id = cid and i = p_imagem) then
    raise exception 'escolha uma das imagens da lista'; end if;
  et := jsonb_build_object(
    'tema', jsonb_build_object('texto', btrim(p_titulo), 'refs', '["","",""]'::jsonb, 'status', 'Aprovado'),
    'roteiro', '{"texto":"","status":"Aprovado"}'::jsonb, 'direcao', '{"texto":"","edicao":"","status":"Aprovado"}'::jsonb,
    'midia', jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('id', p_imagem, 'nome', p_imagem, 'tipo', 'image/jpeg')), 'status', 'Aprovado'),
    'legenda', jsonb_build_object('texto', btrim(p_legenda), 'status', 'Aprovado'));
  if pid is null then
    if (select count(*) from public.posts where cliente_id = cid) >= 50 then raise exception 'limite de 50 posts na demonstração'; end if;
    pid := left(replace(gen_random_uuid()::text, '-', ''), 20);
    insert into public.posts (id, data) values (pid, jsonb_build_object('clienteId', cid, 'titulo', btrim(p_titulo), 'data', agora, 'hora', '10:00',
      'mes', left(agora, 7), 'canal', 'Feed', 'formato', 'Estático', 'redes', '["Instagram","Facebook"]'::jsonb, 'tags', '[]'::jsonb,
      'publicacao', 'Não programado', 'status', 'Aprovado', 'etapas', et));
  else
    perform 1 from public.posts where id = pid and cliente_id = cid for update;
    if not found then raise exception 'post não encontrado'; end if;
    if exists (select 1 from public.meta_envios where post_id = pid and status not in ('cancelado', 'erro')) then raise exception 'este post já foi enviado; crie outro'; end if;
    update public.posts set data = data || jsonb_build_object('titulo', btrim(p_titulo), 'etapas', et), atualizado_em = now() where id = pid;
  end if;
  return pid;
end $$;

-- Publica direto, sem o Revisor e a fila: quem escreve e confirma é a própria pessoa, só no cliente fictício.
create or replace function public.demo_publicar(p_post text, p_conexoes uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare cid text := public._demo_cliente(); p record; c public.meta_conexoes; g uuid := gen_random_uuid(); n int := 0;
begin
  if cid is null then raise exception 'sem_permissao'; end if;
  select id, data into p from public.posts where id = p_post and cliente_id = cid for update;
  if p.id is null then raise exception 'post não encontrado'; end if;
  if (select count(*) from public.meta_envios where cliente_id = cid and criado_em > now() - interval '1 day') >= 20 then raise exception 'limite de 20 publicações por dia na demonstração'; end if;
  for c in select * from public.meta_conexoes where id = any(p_conexoes) and cliente_id = cid loop
    if c.status <> 'ativa' then raise exception 'reconecte a conta %', coalesce(c.usuario, c.nome); end if;
    if exists (select 1 from public.meta_envios e where e.post_id = p.id and e.conexao_id = c.id and e.status not in ('cancelado', 'erro')) then
      raise exception 'este post já foi enviado para %', coalesce('@' || c.usuario, c.nome); end if;
    insert into public.meta_envios (grupo, cliente_id, post_id, conexao_id, rede, conta, formato, legenda, midias, assinatura, quando, status, aprovado_por, aprovado_em)
    values (g, cid, p.id, c.id, c.rede, coalesce('@' || c.usuario, c.nome), 'imagem', public._legenda_limpa(p.data->'etapas'->'legenda'->>'texto'),
      jsonb_build_array(jsonb_build_object('id', p.data->'etapas'->'midia'->'itens'->0->>'id', 'tipo', 'image/jpeg')),
      public._post_assinatura(p.data), now(), 'agendado', auth.uid(), now());
    n := n + 1;
  end loop;
  if n = 0 or n <> (select count(distinct u) from unnest(p_conexoes) u) then raise exception 'escolha uma conta conectada'; end if;
  update public.posts set data = data || '{"publicacao":"Programação automática"}'::jsonb, atualizado_em = now() where id = p.id;
  return g;
end $$;

-- 6. O admin libera uma conta que já se cadastrou e espera liberação
create or replace function public.demo_liberar(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare cid text;
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  select id into cid from public.clientes where data->>'demonstracao' = 'true' and coalesce(data->>'excluido', 'false') <> 'true' order by id limit 1;
  if cid is null then raise exception 'o cliente fictício não existe'; end if;
  update public.profiles set papel = 'demonstracao', permissoes = null, suspenso = false where id = p_user and papel = 'pendente';
  if not found then raise exception 'esta conta não está esperando liberação'; end if;
  insert into public.demo_acessos (user_id, cliente_id) values (p_user, cid)
  on conflict (user_id) do update set cliente_id = excluded.cliente_id, expira_em = now() + interval '60 days', criado_por = auth.uid();
end $$;

revoke all on function public.demo_salvar_post(text, text, text, text), public.demo_publicar(text, uuid[]), public.demo_liberar(uuid) from public, anon;
grant execute on function public.demo_salvar_post(text, text, text, text), public.demo_publicar(text, uuid[]), public.demo_liberar(uuid) to authenticated;

-- 7. O cliente fictício. Fica "Pausado" para as automações dos clientes ativos não gerarem trabalho para ele.
insert into public.clientes (id, data) values ('demo-meta', '{"nome":"Café Aurora (demonstração)","segmento":"Cafeteria fictícia","status":"Pausado","tipo":"Pontual","demonstracao":true,"demoImagens":["demo-cafe-1.jpg","demo-cafe-2.jpg","demo-cafe-3.jpg"]}')
on conflict (id) do nothing;
