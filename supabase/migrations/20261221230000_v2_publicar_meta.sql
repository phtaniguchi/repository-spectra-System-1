-- Publicar nas redes (parte 3 da conexão com a Meta).
-- Caminho de uma publicação, sempre nesta ordem:
--   1. o post tem as 5 etapas aprovadas e alguém da equipe clica em "Publicar nas redes" (publicacao_pedir);
--   2. o Revisor de compliance, no Mac, confere a versão final (pedido 'revisar_publicacao' na fila de demandas);
--   3. a publicação entra na fila de aprovação; só depois do "Aprovar" ela fica agendada;
--   4. no horário, a função meta-publicar envia para o Instagram e/ou o Facebook.
-- O que foi revisado fica congelado aqui (legenda e mídias). Se o post mudar depois, a publicação não sai.
-- Nenhuma tela consegue pular etapas: a tabela não aceita escrita da equipe, só pelas funções abaixo.
-- Para desfazer: cron.unschedule('spectra-publicar-meta'); drop dos 2 gatilhos, da tabela meta_envios e das funções abaixo.

-- 1. Uma linha por conta (o mesmo pedido para Instagram e Facebook = 2 linhas com o mesmo grupo)
create table if not exists public.meta_envios (
  id uuid primary key default gen_random_uuid(),
  grupo uuid not null,
  cliente_id text not null references public.clientes(id) on delete cascade,
  post_id text references public.posts(id) on delete set null,
  conexao_id uuid references public.meta_conexoes(id) on delete set null,
  rede text not null check (rede in ('instagram','facebook')),
  conta text,
  formato text not null check (formato in ('imagem','carrossel','reels','story')),
  legenda text not null default '',
  midias jsonb not null,                       -- [{ "id": arquivo no Storage, "tipo": "image/jpeg" | "video/mp4" }]
  capa_id text,                                -- capa do Reels (JPEG)
  assinatura text not null,                    -- retrato do post na hora do pedido
  quando timestamptz,                          -- vazio = assim que for aprovado
  status text not null default 'em_revisao' check (status in
    ('em_revisao','aguardando_aprovacao','agendado','enviando','processando','publicado','erro','conferir','cancelado')),
  demanda_id uuid references public.demandas(id) on delete set null,
  aprovacao_id uuid references public.aprovacoes(id) on delete set null,
  pedido_por uuid default auth.uid(),
  aprovado_por uuid,
  aprovado_em timestamptz,
  tentativas int not null default 0,
  proxima_em timestamptz,                      -- quando o servidor deve olhar de novo
  pego_em timestamptz,
  preparo jsonb not null default '{}'::jsonb,  -- ids intermediários da Meta
  publicar_em timestamptz,                     -- hora em que a ordem final de publicar foi enviada
  midia_id text,
  link text,
  publicado_em timestamptz,
  erro text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists meta_envios_cliente_idx on public.meta_envios (cliente_id, criado_em desc);
create index if not exists meta_envios_post_idx on public.meta_envios (post_id);
create index if not exists meta_envios_demanda_idx on public.meta_envios (demanda_id);
create index if not exists meta_envios_fila_idx on public.meta_envios (status, quando);
-- O mesmo post nunca vai duas vezes para a mesma conta.
create unique index if not exists meta_envios_unico on public.meta_envios (post_id, conexao_id) where status not in ('cancelado');
alter table public.meta_envios enable row level security;
revoke all on public.meta_envios from anon, authenticated;
grant select on public.meta_envios to authenticated;
drop policy if exists "equipe le envios" on public.meta_envios;
create policy "equipe le envios" on public.meta_envios for select to authenticated using (public.acesso('clientes'));
do $$ begin
  begin alter publication supabase_realtime add table public.meta_envios; exception when others then null; end;
end $$;

-- Retrato do que vai para a rede: se qualquer parte mudar, o retrato muda.
create or replace function public._post_assinatura(d jsonb)
returns text language sql immutable set search_path = public as $$
  select md5(coalesce(d->'etapas'->'legenda'->>'texto', '') || '|' ||
             coalesce((select string_agg(x->>'id', ',' order by n) from jsonb_array_elements(d->'etapas'->'midia'->'itens') with ordinality t(x, n)), '') || '|' ||
             coalesce(d->'etapas'->'midia'->>'capaId', '') || '|' || coalesce(d->>'canal', '') || '|' || coalesce(d->>'formato', ''));
$$;

-- As 5 etapas estão aprovadas?
create or replace function public._post_aprovado(d jsonb)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(bool_and(d->'etapas'->k->>'status' = 'Aprovado'), false)
    from unnest(array['tema','roteiro','direcao','midia','legenda']) k;
$$;

-- A legenda do editor aceita **negrito** e _itálico_; as redes mostrariam os símbolos.
create or replace function public._legenda_limpa(t text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(replace(coalesce(t, ''), '**', ''), '(^|\s)_([^_\n]+)_(?=$|[\s.,;:!?)])', '\1\2', 'g'), E' \n\r\t');
$$;

-- 2. Pedir a publicação
create or replace function public.publicacao_pedir(p_post text, p_conexoes uuid[], p_midias jsonb, p_capa text default null, p_quando timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  p record; c public.meta_conexoes; g uuid := gen_random_uuid(); dem uuid; x jsonb;
  leg text; fmt text; n int; videos int; contas jsonb := '[]'::jsonb;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select id, cliente_id, data into p from public.posts where id = p_post for update;
  if p.id is null then raise exception 'post não encontrado'; end if;
  if not public._post_aprovado(p.data) then raise exception 'aprove as 5 etapas do post antes de publicar'; end if;
  if coalesce(cardinality(p_conexoes), 0) = 0 then raise exception 'escolha pelo menos uma conta'; end if;
  if p_quando is not null and p_quando < now() - interval '5 minutes' then raise exception 'o horário escolhido já passou'; end if;
  if p_quando is not null and p_quando > now() + interval '180 days' then raise exception 'o horário escolhido está longe demais'; end if;

  if jsonb_typeof(p_midias) is distinct from 'array' then raise exception 'mídias inválidas'; end if;
  n := jsonb_array_length(p_midias);
  if n = 0 then raise exception 'o post não tem mídia'; end if;
  if n <> jsonb_array_length(coalesce(p.data->'etapas'->'midia'->'itens', '[]'::jsonb)) then raise exception 'as mídias não batem com as do post; abra o post de novo'; end if;
  if n > 10 then raise exception 'o limite é de 10 mídias por post'; end if;
  for x in select * from jsonb_array_elements(p_midias) loop
    if coalesce(x->>'tipo', '') not in ('image/jpeg', 'video/mp4', 'video/quicktime') then raise exception 'as redes só aceitam imagem JPEG e vídeo MP4 ou MOV'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = x->>'id') then raise exception 'arquivo de mídia não encontrado'; end if;
  end loop;
  if p_capa is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = p_capa) then raise exception 'capa não encontrada'; end if;
  select count(*) into videos from jsonb_array_elements(p_midias) m where m->>'tipo' like 'video/%';

  if p.data->>'canal' = 'Stories' then
    if n > 1 then raise exception 'por enquanto, cada story leva uma mídia só'; end if;
    fmt := 'story';
  elsif n > 1 then fmt := 'carrossel';
  elsif videos = 1 then fmt := 'reels';
  else fmt := 'imagem'; end if;

  leg := public._legenda_limpa(p.data->'etapas'->'legenda'->>'texto');
  if fmt <> 'story' and leg = '' then raise exception 'o post está sem legenda'; end if;

  for c in select * from public.meta_conexoes where id = any(p_conexoes) loop
    if c.cliente_id <> p.cliente_id then raise exception 'esta conta não é deste cliente'; end if;
    if c.status <> 'ativa' then raise exception 'a conta % precisa ser reconectada na aba Redes', coalesce(c.usuario, c.nome); end if;
    if c.rede = 'instagram' and length(leg) > 2200 then raise exception 'a legenda passa de 2.200 caracteres, o limite do Instagram'; end if;
    if c.rede = 'facebook' and fmt = 'story' then raise exception 'stories no Facebook ainda não estão disponíveis'; end if;
    if c.rede = 'facebook' and fmt = 'carrossel' and videos > 0 then raise exception 'no Facebook, o carrossel só pode ter imagens'; end if;
    if exists (select 1 from public.meta_envios e where e.post_id = p.id and e.conexao_id = c.id and e.status <> 'cancelado') then
      raise exception 'este post já tem uma publicação para %', coalesce('@' || c.usuario, c.nome); end if;
    contas := contas || jsonb_build_object('rede', c.rede, 'conta', coalesce('@' || c.usuario, c.nome));
    insert into public.meta_envios (grupo, cliente_id, post_id, conexao_id, rede, conta, formato, legenda, midias, capa_id, assinatura, quando)
    values (g, p.cliente_id, p.id, c.id, c.rede, coalesce('@' || c.usuario, c.nome), fmt, leg, p_midias,
            case when fmt = 'reels' then p_capa end, public._post_assinatura(p.data), p_quando);
  end loop;
  if jsonb_array_length(contas) <> (select count(distinct u) from unnest(p_conexoes) u) then raise exception 'conta não encontrada'; end if;

  insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, prioridade, criado_por)
  values ('qa', p.cliente_id, 'revisar_publicacao', left('Publicar: ' || coalesce(nullif(p.data->>'titulo', ''), 'post'), 200),
          'Conferir a versão final deste post antes de ele ser publicado nas redes.',
          jsonb_build_object('post_id', p.id, 'publicacao', jsonb_build_object('grupo', g, 'contas', contas, 'formato', fmt,
            'legenda', case when fmt = 'story' then '' else leg end, 'midias', p_midias, 'capa_id', p_capa, 'quando', p_quando)),
          'normal', auth.uid())
  returning id into dem;
  update public.meta_envios set demanda_id = dem where grupo = g;
  update public.posts set data = data || '{"publicacao":"Programação automática"}'::jsonb, atualizado_em = now() where id = p.id;
  return g;
end $$;

-- 3. A revisão anda junto com o pedido no Mac
create or replace function public._envio_da_demanda()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipo <> 'revisar_publicacao' or new.status is not distinct from old.status then return new; end if;
  if new.status = 'entregue' then
    update public.meta_envios set status = 'aguardando_aprovacao', aprovacao_id = new.aprovacao_id, erro = null, atualizado_em = now()
     where demanda_id = new.id and status = 'em_revisao';
  elsif new.status = 'erro' then
    update public.meta_envios set status = 'erro', erro = 'A revisão não terminou: ' || left(coalesce(new.erro, 'erro no Mac'), 300), atualizado_em = now()
     where demanda_id = new.id and status = 'em_revisao';
  elsif new.status = 'cancelada' then
    update public.meta_envios set status = 'cancelado', erro = 'Revisão cancelada.', atualizado_em = now()
     where demanda_id = new.id and aprovado_em is null and status in ('em_revisao', 'erro');
  else
    update public.meta_envios set status = 'em_revisao', erro = null, atualizado_em = now()
     where demanda_id = new.id and aprovado_em is null and status = 'erro';
  end if;
  return new;
end $$;
drop trigger if exists envio_da_demanda on public.demandas;
create trigger envio_da_demanda after update of status on public.demandas for each row execute function public._envio_da_demanda();

-- 4. A decisão na fila de aprovação agenda ou cancela
create or replace function public._envio_da_aprovacao()
returns trigger language plpgsql security definer set search_path = public as $$
declare e record;
begin
  if new.tipo <> 'revisar_publicacao' or new.status is not distinct from old.status then return new; end if;
  if new.status = 'aprovado' then
    if auth.uid() is null or new.checagens is null then raise exception 'sem_permissao'; end if;
    if not exists (select 1 from public.meta_envios where aprovacao_id = new.id and status = 'aguardando_aprovacao') then
      raise exception 'esta publicação foi cancelada; peça de novo no post'; end if;
    for e in select m.id, m.assinatura, p.data from public.meta_envios m left join public.posts p on p.id = m.post_id
              where m.aprovacao_id = new.id and m.status = 'aguardando_aprovacao' loop
      if e.data is null or not public._post_aprovado(e.data) or public._post_assinatura(e.data) <> e.assinatura then
        raise exception 'o post mudou depois da revisão; rejeite esta publicação e peça de novo no post'; end if;
    end loop;
    update public.meta_envios set status = 'agendado', aprovado_por = auth.uid(), aprovado_em = now(), quando = coalesce(quando, now()), atualizado_em = now()
     where aprovacao_id = new.id and status = 'aguardando_aprovacao';
  elsif new.status in ('rejeitado', 'ajuste') then
    update public.meta_envios set status = 'cancelado', erro = 'Não aprovada na fila.', atualizado_em = now()
     where aprovacao_id = new.id and status in ('aguardando_aprovacao', 'agendado');
    update public.posts p set data = p.data || '{"publicacao":"Não programado"}'::jsonb, atualizado_em = now()
     where p.id in (select post_id from public.meta_envios where aprovacao_id = new.id)
       and not exists (select 1 from public.meta_envios m where m.post_id = p.id and m.status <> 'cancelado');
  end if;
  return new;
end $$;
drop trigger if exists envio_da_aprovacao on public.aprovacoes;
create trigger envio_da_aprovacao after update of status on public.aprovacoes for each row execute function public._envio_da_aprovacao();

-- 5. Cancelar (enquanto não começou a sair) e tentar de novo
create or replace function public.publicacao_cancelar(p_envio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.meta_envios;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select * into e from public.meta_envios where id = p_envio for update;
  if e.id is null then raise exception 'publicação não encontrada'; end if;
  if e.status not in ('em_revisao', 'aguardando_aprovacao', 'agendado', 'erro') then raise exception 'esta publicação já saiu ou está saindo agora'; end if;
  update public.meta_envios set status = 'cancelado', erro = 'Cancelada pela equipe.', atualizado_em = now() where id = e.id;
  -- Era a última do pedido: tira também a revisão e a aprovação pendentes.
  if not exists (select 1 from public.meta_envios where grupo = e.grupo and status <> 'cancelado') then
    update public.demandas set status = 'cancelada', atualizado_em = now() where id = e.demanda_id and status in ('na_fila', 'aguardando_cota', 'erro');
    update public.aprovacoes set status = 'rejeitado', feedback = 'Publicação cancelada no post.', decidido_por = auth.uid(), decidido_em = now()
     where id = e.aprovacao_id and status = 'pendente';
  end if;
  if not exists (select 1 from public.meta_envios where post_id = e.post_id and status <> 'cancelado') then
    update public.posts set data = data || '{"publicacao":"Não programado"}'::jsonb, atualizado_em = now() where id = e.post_id;
  end if;
end $$;

create or replace function public.publicacao_repetir(p_envio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.meta_envios;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select * into e from public.meta_envios where id = p_envio for update;
  if e.id is null or e.status <> 'erro' then raise exception 'só dá para repetir uma publicação com erro'; end if;
  if e.aprovado_em is null then
    -- Parou na revisão: devolve o pedido ao Revisor.
    update public.demandas set status = 'na_fila', tentativas = 0, erro = null, atualizado_em = now() where id = e.demanda_id and status = 'erro';
    if not found then raise exception 'a revisão não existe mais; cancele e peça de novo'; end if;
  else
    update public.meta_envios set status = 'agendado', quando = now(), tentativas = 0, proxima_em = null, preparo = '{}'::jsonb, publicar_em = null,
      erro = null, atualizado_em = now() where id = e.id;
  end if;
end $$;

-- 6. Só para o servidor: pega o que está na hora, sem nunca pegar duas vezes
create or replace function public._envios_pegar(p_max int default 3)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.meta_envios; pd jsonb; cx public.meta_conexoes; saida jsonb := '[]'::jsonb;
begin
  for e in select * from public.meta_envios
            where aprovado_em is not null and (
                  (status = 'agendado' and quando <= now() and coalesce(proxima_em, now()) <= now())
               or (status = 'processando' and coalesce(proxima_em, now()) <= now())
               or (status = 'enviando' and pego_em < now() - interval '5 minutes'))   -- a rodada anterior caiu no meio
            order by quando limit p_max for update skip locked loop
    select data into pd from public.posts where id = e.post_id;
    select * into cx from public.meta_conexoes where id = e.conexao_id;
    if e.publicar_em is null and (pd is null or not public._post_aprovado(pd) or public._post_assinatura(pd) <> e.assinatura) then
      update public.meta_envios set status = 'cancelado', erro = 'O post mudou depois da aprovação. Peça a publicação de novo.', atualizado_em = now() where id = e.id;
      continue;
    end if;
    if cx.id is null or cx.status <> 'ativa' then
      update public.meta_envios set status = case when e.publicar_em is null then 'erro' else 'conferir' end,
        erro = 'A conta não está conectada. Reconecte na aba Redes e tente de novo.', atualizado_em = now() where id = e.id;
      continue;
    end if;
    if e.status = 'enviando' and e.tentativas >= 4 then   -- caiu várias vezes: para e chama uma pessoa
      update public.meta_envios set status = case when e.publicar_em is null then 'erro' else 'conferir' end,
        erro = 'O envio parou no meio várias vezes.', atualizado_em = now() where id = e.id;
      continue;
    end if;
    update public.meta_envios set status = 'enviando', pego_em = now(), atualizado_em = now(),
      tentativas = e.tentativas + case when e.status = 'enviando' then 1 else 0 end where id = e.id returning * into e;
    saida := saida || (to_jsonb(e) || jsonb_build_object('conta_id', cx.conta_id));
  end loop;
  return saida;
end $$;

create or replace function public._meta_publicar_disparar()
returns void language plpgsql security definer set search_path = public, vault as $$
begin
  if not exists (select 1 from public.meta_envios where aprovado_em is not null and (
       (status = 'agendado' and quando <= now() and coalesce(proxima_em, now()) <= now())
    or (status = 'processando' and coalesce(proxima_em, now()) <= now())
    or (status = 'enviando' and pego_em < now() - interval '5 minutes'))) then return; end if;
  perform net.http_post(
    url := 'https://lqlnsbnafbccyesdaqhj.supabase.co/functions/v1/meta-publicar',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_metricas_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000);
end $$;

-- Depois que tudo do post saiu, marca o post como publicado.
create or replace function public._envio_publicado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'publicado' and old.status <> 'publicado'
     and not exists (select 1 from public.meta_envios where grupo = new.grupo and status not in ('publicado', 'cancelado')) then
    update public.posts set data = data || '{"publicacao":"Publicado"}'::jsonb, atualizado_em = now() where id = new.post_id;
  end if;
  return new;
end $$;
drop trigger if exists envio_publicado on public.meta_envios;
create trigger envio_publicado after update of status on public.meta_envios for each row execute function public._envio_publicado();

revoke all on function public._post_assinatura(jsonb), public._post_aprovado(jsonb), public._legenda_limpa(text), public._envio_da_demanda(),
  public._envio_da_aprovacao(), public._envio_publicado(), public._envios_pegar(int), public._meta_publicar_disparar() from public, anon, authenticated;
grant execute on function public._envios_pegar(int) to service_role;
revoke all on function public.publicacao_pedir(text, uuid[], jsonb, text, timestamptz), public.publicacao_cancelar(uuid), public.publicacao_repetir(uuid) from public, anon;
grant execute on function public.publicacao_pedir(text, uuid[], jsonb, text, timestamptz), public.publicacao_cancelar(uuid), public.publicacao_repetir(uuid) to authenticated;

-- 7. Relógio: olha a cada minuto; só chama a função quando há algo na hora.
select cron.unschedule(jobid) from cron.job where jobname = 'spectra-publicar-meta';
select cron.schedule('spectra-publicar-meta', '* * * * *', 'select public._meta_publicar_disparar()');
