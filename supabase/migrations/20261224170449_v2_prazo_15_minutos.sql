-- Prazo da publicação programada (regra do Pedro, 24/12/2026): um post programado só sai até 15 minutos depois
-- do horário marcado. Passou disso, ele não sai sozinho: a publicação é cancelada, a equipe recebe um aviso e
-- escolhe outro horário. "Publicar agora" não tem horário marcado, então não tem prazo.
-- Para desfazer: drop do gatilho envio_limite e das funções _envio_limite e _envios_vencer; recriar
-- _envios_pegar, _meta_publicar_disparar, _envio_da_aprovacao e publicacao_repetir de 20261221223413.

alter table public.meta_envios add column if not exists limite timestamptz;      -- vazio = sem prazo
alter table public.meta_envios add column if not exists vencido_em timestamptz;  -- quando perdeu o prazo

-- 1. O prazo nasce com o pedido. Depois, "quando" pode mudar (tentar de novo), mas o prazo não.
create or replace function public._envio_limite()
returns trigger language plpgsql set search_path = public as $$
begin
  new.limite := new.quando + interval '15 minutes';
  return new;
end $$;
drop trigger if exists envio_limite on public.meta_envios;
create trigger envio_limite before insert on public.meta_envios for each row execute function public._envio_limite();

-- 2. Cancela o que perdeu o prazo e avisa a equipe. Nunca mexe no que já recebeu a ordem final (publicar_em):
--    ali o post pode ter saído. Um envio em curso é barrado pela própria função meta-publicar.
create or replace function public._envios_vencer()
returns void language plpgsql security definer set search_path = public as $$
declare g record;
begin
  for g in
    with v as (
      update public.meta_envios set status = 'cancelado', vencido_em = now(), proxima_em = null, atualizado_em = now(),
        erro = 'Passou de 15 minutos do horário marcado e o post não saiu. Escolha outro horário.'
               || case when status = 'erro' and erro is not null then ' Antes disso: ' || erro else '' end
       where limite < now() and publicar_em is null
         and (status in ('em_revisao', 'aguardando_aprovacao', 'agendado', 'processando', 'erro')
              or (status = 'enviando' and pego_em < now() - interval '5 minutes'))
      returning grupo, cliente_id, post_id, conta, limite
    )
    select v.grupo, v.cliente_id, v.post_id, string_agg(coalesce(v.conta, 'a conta'), ' e ') contas, min(v.limite) - interval '15 minutes' marcado
      from v group by 1, 2, 3
  loop
    insert into public.notificacoes (id, data) values (left(replace(gen_random_uuid()::text, '-', ''), 20), jsonb_build_object(
      'tipo', 'publicacao', 'em', now(), 'lida', false, 'clienteId', g.cliente_id,
      'texto', format('"%s" não saiu em %s: passou de 15 minutos do horário marcado (%s). Escolha outro horário no post.',
        coalesce((select nullif(p.data->>'titulo', '') from public.posts p where p.id = g.post_id), 'O post'), g.contas,
        to_char(g.marcado at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI'))));
  end loop;

  -- Tira da fila a revisão e a aprovação que não servem mais, inclusive a que o Revisor entregou depois do prazo.
  update public.demandas d set status = 'cancelada', atualizado_em = now()
   where d.tipo = 'revisar_publicacao' and d.status in ('na_fila', 'aguardando_cota', 'erro')
     and exists (select 1 from public.meta_envios m where m.demanda_id = d.id and m.vencido_em is not null)
     and not exists (select 1 from public.meta_envios m where m.demanda_id = d.id and m.status <> 'cancelado');
  update public.aprovacoes a set status = 'rejeitado', feedback = 'O prazo de 15 minutos do horário marcado passou.', decidido_em = now()
   where a.tipo = 'revisar_publicacao' and a.status = 'pendente'
     and exists (select 1 from public.demandas d join public.meta_envios m on m.demanda_id = d.id where d.aprovacao_id = a.id and m.vencido_em is not null)
     and not exists (select 1 from public.demandas d join public.meta_envios m on m.demanda_id = d.id where d.aprovacao_id = a.id and m.status <> 'cancelado');

  -- O post volta a "Não programado", ou a "Publicado" se outra conta do mesmo pedido já saiu.
  update public.posts p set atualizado_em = now(), data = p.data || jsonb_build_object('publicacao',
      case when exists (select 1 from public.meta_envios m where m.post_id = p.id and m.status = 'publicado') then 'Publicado' else 'Não programado' end)
   where p.data->>'publicacao' = 'Programação automática'
     and exists (select 1 from public.meta_envios m where m.post_id = p.id and m.vencido_em is not null)
     and not exists (select 1 from public.meta_envios m where m.post_id = p.id and m.status not in ('cancelado', 'publicado'));
end $$;
revoke all on function public._envio_limite(), public._envios_vencer() from public, anon, authenticated;
grant execute on function public._envios_vencer() to service_role;

-- 3. As funções de antes, agora com o prazo.
create or replace function public._envio_da_aprovacao()
returns trigger language plpgsql security definer set search_path = public as $$
declare e record;
begin
  if new.tipo <> 'revisar_publicacao' or new.status is not distinct from old.status then return new; end if;
  if new.status = 'aprovado' then
    if auth.uid() is null or new.checagens is null then raise exception 'sem_permissao'; end if;
    if not exists (select 1 from public.meta_envios where aprovacao_id = new.id and status = 'aguardando_aprovacao') then
      raise exception 'esta publicação foi cancelada; peça de novo no post'; end if;
    if exists (select 1 from public.meta_envios where aprovacao_id = new.id and status = 'aguardando_aprovacao' and limite < now()) then
      raise exception 'passou de 15 minutos do horário marcado; escolha outro horário no post'; end if;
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

create or replace function public._envios_pegar(p_max int default 3)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.meta_envios; pd jsonb; cx public.meta_conexoes; saida jsonb := '[]'::jsonb;
begin
  perform public._envios_vencer();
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
  perform public._envios_vencer();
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

create or replace function public.publicacao_repetir(p_envio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.meta_envios;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select * into e from public.meta_envios where id = p_envio for update;
  if e.id is null or e.status <> 'erro' then raise exception 'só dá para repetir uma publicação com erro'; end if;
  if e.limite < now() then raise exception 'passou de 15 minutos do horário marcado; escolha outro horário no post'; end if;
  if e.aprovado_em is null then
    -- Parou na revisão: devolve o pedido ao Revisor.
    update public.demandas set status = 'na_fila', tentativas = 0, erro = null, atualizado_em = now() where id = e.demanda_id and status = 'erro';
    if not found then raise exception 'a revisão não existe mais; cancele e peça de novo'; end if;
  else
    update public.meta_envios set status = 'agendado', quando = now(), tentativas = 0, proxima_em = null, preparo = '{}'::jsonb, publicar_em = null,
      erro = null, atualizado_em = now() where id = e.id;
  end if;
end $$;
