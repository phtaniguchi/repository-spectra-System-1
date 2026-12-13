-- Fase 4 (parte B): Designer.
-- 1) O Mac envia as artes (PNG) para o Storage com uma autorização de uso único, presa a um pedido do Designer
--    em produção. Ninguém mais consegue enviar com ela: o nome do arquivo carrega um código impossível de
--    adivinhar, que vale 30 minutos e no máximo 12 imagens.
-- 2) O pedido passa a trazer as imagens do cliente que estão em Arquivos (para o Designer usar fotos reais).
-- 3) O Designer ganha a tarefa "criar_arte" (sempre passa pela fila de aprovação).

-- 1. Autorizações de envio (só as funções abaixo leem esta tabela)
create table if not exists public.especialistas_envios (
  token text primary key check (token ~ '^[0-9a-f]{64}$'),
  demanda_id uuid not null references public.demandas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 minutes'
);
create index if not exists especialistas_envios_demanda_idx on public.especialistas_envios (demanda_id);
alter table public.especialistas_envios enable row level security;

-- O Mac pede uma autorização para o pedido que está produzindo. Só pedidos do Designer em produção.
create or replace function public.especialista_autorizar_envio(p_chave text, p_demanda uuid) returns text
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; t text;
begin
  k := public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.status <> 'em_producao' or d.agente_id <> 'designer' then
    raise exception 'envio nao autorizado';
  end if;
  if (select count(*) from public.especialistas_envios where demanda_id = d.id) >= 3 then
    raise exception 'limite de envios deste pedido';
  end if;
  t := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.especialistas_envios(token, demanda_id) values (t, d.id);
  return t;
end $$;

-- Usada pela regra do Storage: o nome precisa ser esp-<código>-<n>.png, com código válido e pedido em produção.
create or replace function public._envio_esp_ok(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m text[];
begin
  m := regexp_match(coalesce(p_nome, ''), '^esp-([0-9a-f]{64})-([0-9]{1,2})\.png$');
  if m is null then return false; end if;
  return exists (
      select 1 from public.especialistas_envios e join public.demandas d on d.id = e.demanda_id
       where e.token = m[1] and e.expira_em > now() and d.status = 'em_producao')
    and (select count(*) from storage.objects o where o.bucket_id = 'midias' and o.name like 'esp-' || m[1] || '-%') < 12;
end $$;

revoke all on function public.especialista_autorizar_envio(text, uuid) from public;
revoke all on function public._envio_esp_ok(text) from public;
grant execute on function public.especialista_autorizar_envio(text, uuid) to anon, authenticated;
grant execute on function public._envio_esp_ok(text) to anon;

create policy "midias: mac envia arte" on storage.objects for insert to anon
  with check (bucket_id = 'midias' and public._envio_esp_ok(name));

-- 2. Pedido com as imagens do cliente
create or replace function public.especialista_pegar(p_chave text, p_agentes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; c jsonb;
begin
  k := public._especialista_chave(p_chave);

  -- Demanda travada há mais de 45 min (Mac desligou no meio) volta para a fila; após 3 tentativas vira erro.
  update public.demandas set
    status = case when tentativas >= 3 then 'erro' else 'na_fila' end,
    erro = case when tentativas >= 3 then 'Parou no meio 3 vezes.' else erro end,
    atualizado_em = now()
  where status = 'em_producao' and pego_em < now() - interval '45 minutes';

  -- Quem esperava cota tenta de novo depois de 1 hora.
  update public.demandas set status = 'na_fila', atualizado_em = now()
  where status = 'aguardando_cota' and atualizado_em < now() - interval '1 hour';

  select dm.* into d from public.demandas dm
    join public.agentes a on a.id = dm.agente_id and a.ativo
   where dm.status = 'na_fila' and dm.agente_id = any(p_agentes)
   order by case dm.prioridade when 'alta' then 0 when 'normal' then 1 else 2 end, dm.criado_em
   limit 1
   for update of dm skip locked;
  if d.id is null then return null; end if;

  update public.demandas set status = 'em_producao', tentativas = tentativas + 1, pego_por = k.nome,
    pego_em = now(), erro = null, atualizado_em = now()
  where id = d.id;

  if d.cliente_id is not null then
    select jsonb_build_object(
      'id', cl.id, 'nome', cl.data->>'nome', 'segmento', cl.data->>'segmento', 'handle', cl.data->>'handle',
      'tipo', cl.data->>'tipo', 'cidade', cl.data->>'cidade', 'whatsapp', cl.data->>'whatsapp',
      'servicos', cl.data->'servicos', 'redes', cl.data->'redes',
      'memoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', m.categoria, 'texto', m.texto) order by m.criado_em)
                  from public.marca_memoria m where m.cliente_id = cl.id and m.ativo), '[]'::jsonb),
      'briefing', (select b.data->>'respostas' from public.briefings b where b.cliente_id = cl.id limit 1),
      'briefing_perguntas', (select b.data->>'perguntas' from public.briefings b where b.cliente_id = cl.id limit 1),
      'briefing_diretrizes', (select b.data->>'diretrizes' from public.briefings b where b.cliente_id = cl.id limit 1),
      -- Posts dos últimos 30 dias e dos próximos 90 (ou sem data), para não repetir pauta.
      'posts', coalesce((select jsonb_agg(x order by x->>'data' nulls last) from (
          select jsonb_build_object('data', p.data->>'data', 'titulo', p.data->>'titulo', 'formato', p.data->>'formato',
                                    'canal', p.data->>'canal', 'status', p.data->>'status',
                                    'tema', p.data->'etapas'->'tema'->>'texto') x
            from public.posts p
           where p.cliente_id = cl.id
             and (p.data->>'data' is null or p.data->>'data' between to_char(current_date - 30, 'YYYY-MM-DD') and to_char(current_date + 90, 'YYYY-MM-DD'))
           order by p.data->>'data' nulls last
           limit 80) t), '[]'::jsonb),
      'datas_estrategicas', coalesce((select jsonb_agg(jsonb_build_object('data', de.data->>'data', 'nome', de.data->>'nome', 'ideia', de.data->>'ideia') order by de.data->>'data')
          from public.datas_estrategicas de
         where de.cliente_id = cl.id and de.data->>'data' >= to_char(current_date, 'YYYY-MM-DD')), '[]'::jsonb),
      'analise', (select a.data->>'documento' from public.analises a where a.cliente_id = cl.id
                   order by (a.data->>'versao')::int desc nulls last limit 1),
      'kit_visual', (select kv.data - 'clienteId' from public.kits_visuais kv where kv.cliente_id = cl.id limit 1),
      -- Imagens do cliente em Arquivos (o Mac monta o endereço público a partir do id).
      'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', ar.data->>'assetId', 'nome', ar.data->>'nome', 'pasta', ar.data->>'pasta') order by ar.data->>'em' desc nulls last)
          from (select * from public.arquivos x
                 where x.cliente_id = cl.id and x.data->>'assetId' is not null and x.data->>'tipo' like 'image/%'
                 order by x.data->>'em' desc nulls last limit 40) ar), '[]'::jsonb)
    ) into c from public.clientes cl where cl.id = d.cliente_id;
  end if;

  return jsonb_build_object(
    'id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
    'entrada', d.entrada, 'prioridade', d.prioridade, 'tentativa', d.tentativas + 1, 'cliente', c,
    'hoje', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'));
end $$;

revoke all on function public.especialista_pegar(text, text[]) from public;
grant execute on function public.especialista_pegar(text, text[]) to anon, authenticated;

-- 3. Nova tarefa do Designer
update public.agentes set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"criar_arte": "aprovar"}'::jsonb where id = 'designer';
