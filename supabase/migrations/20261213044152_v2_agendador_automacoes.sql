-- Agendador das automações no servidor.
-- O banco confere a cada 5 minutos se alguma automação de agenda está na hora (horário de Brasília) e cria
-- pedidos para os especialistas do Mac. Nenhuma IA é chamada aqui: quem trabalha é o Mac, com a assinatura.
-- Passos em sequência: quando um passo é entregue, o próximo começa com o resultado do anterior.
-- Gatilhos de evento: CRM (pelo portal, via automacoes_evento) e ajuste pedido pelo cliente no portal (gatilho no banco).

create extension if not exists pg_cron;

-- O que o Mac sabe fazer (o mesmo que TIPOS_MAC no portal) e quais tarefas trabalham para um cliente.
create or replace function public._passo_no_mac(p_agente text, p_acao text)
returns boolean language sql immutable as $$
  select (p_agente, p_acao) in (
    ('redator','escrever_post'), ('redator','reescrever_com_feedback'),
    ('estrategista','gerar_calendario'), ('estrategista','gerar_briefing'), ('estrategista','gerar_analise'),
    ('estrategista','buscar_datas'), ('estrategista','extrair_memoria'),
    ('designer','criar_arte'), ('designer','criar_kit_visual'),
    ('gerente','planejar_semana'), ('financeiro','preparar_cobranca'),
    ('editor_video','preparar_pedido'), ('analista','analisar_resultados'));
$$;
create or replace function public._passo_por_cliente(p_agente text)
returns boolean language sql immutable as $$
  select p_agente in ('redator','estrategista','designer','editor_video','analista');
$$;

-- Momento (em UTC) da ocorrência mais recente da agenda até p_ate. Agenda:
-- { "tipo": "agenda", "frequencia": "mensal"|"semanal"|"diaria", "dia": 1..31, "diaSemana": 0(dom)..6, "hora": "HH:MM" }
create or replace function public.agenda_ultima(p_g jsonb, p_ate timestamptz default now())
returns timestamptz language plpgsql stable set search_path = public as $$
declare
  local timestamp := p_ate at time zone 'America/Sao_Paulo';
  h time := coalesce(nullif(p_g->>'hora','')::time, '09:00');
  freq text := coalesce(p_g->>'frequencia', '');
  cand timestamp; d int; ultimo int;
begin
  if freq = 'diaria' then
    cand := local::date + h;
    if cand > local then cand := cand - interval '1 day'; end if;
  elsif freq = 'semanal' then
    d := coalesce((p_g->>'diaSemana')::int, 1);
    cand := (local::date - ((extract(dow from local)::int - d + 7) % 7)) + h;
    if cand > local then cand := cand - interval '7 days'; end if;
  elsif freq = 'mensal' then
    d := greatest(1, least(31, coalesce((p_g->>'dia')::int, 1)));
    ultimo := extract(day from (date_trunc('month', local) + interval '1 month - 1 day'))::int;
    cand := date_trunc('month', local)::date + (least(d, ultimo) - 1) + h;
    if cand > local then
      ultimo := extract(day from (date_trunc('month', local) - interval '1 day'))::int;
      cand := (date_trunc('month', local) - interval '1 month')::date + (least(d, ultimo) - 1) + h;
    end if;
  else
    return null;
  end if;
  return cand at time zone 'America/Sao_Paulo';
end $$;

-- O que cada tarefa recebe quando roda sozinha (sem alguém preenchendo a tela).
create or replace function public._entrada_automatica(p_acao text, p_cliente text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  prox date := (date_trunc('month', hoje) + interval '1 month')::date;
  c jsonb;
begin
  select data into c from public.clientes where id = p_cliente;
  return case p_acao
    when 'gerar_calendario' then jsonb_build_object('periodo', jsonb_build_object('inicio', prox, 'fim', (prox + interval '1 month - 1 day')::date),
      'instrucao', 'Calendário do mês seguinte. Devolva cada post em ''posts'', com tema, roteiro, direção e legenda completos.')
    when 'preparar_cobranca' then jsonb_build_object('mes', to_char(hoje, 'YYYY-MM'), 'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('cliente', cl.data->>'nome', 'mensalidade', coalesce(cl.data->'meta'->'mensalidade', cl.data->'mrr'),
          'contratos', (select jsonb_agg(ct) from jsonb_array_elements(coalesce(cl.data->'contratos', '[]'::jsonb)) ct where ct->>'status' = 'Ativo')) order by cl.data->>'nome')
        from public.clientes cl where coalesce((cl.data->>'excluido')::boolean, false) = false and coalesce(cl.data->>'status', 'Ativo') = 'Ativo'), '[]'::jsonb))
    when 'planejar_semana' then jsonb_build_object('tarefas_abertas', coalesce((
      select jsonb_agg(jsonb_build_object('titulo', t.data->>'titulo', 'cliente', cl.data->>'nome', 'data', t.data->>'data', 'status', t.data->>'status') order by t.data->>'data')
        from (select * from public.tarefas where coalesce(data->>'status', '') <> 'Concluída' order by data->>'data' nulls last limit 120) t
        left join public.clientes cl on cl.id = t.cliente_id), '[]'::jsonb))
    when 'analisar_resultados' then jsonb_build_object('periodo_dias', 7, 'meta_leads_mes', c->'meta'->'metaLeadsMes',
      'aviso', 'Sem métricas conectadas: diga claramente o que falta medir.')
    when 'buscar_datas' then jsonb_build_object('ano', extract(year from prox)::int, 'nicho', c->>'segmento', 'cidade', c->>'cidade')
    when 'gerar_briefing' then jsonb_build_object('nicho', c->>'segmento', 'servicos', c->'servicos')
    else '{}'::jsonb
  end;
end $$;

-- Cria o primeiro passo (que roda no Mac) de uma automação. Passo de cliente sem cliente = um pedido por cliente ativo.
create or replace function public._disparar_automacao(p_auto uuid, p_cliente text, p_entrada jsonb, p_gatilho text, p_desde int default 0)
returns int language plpgsql security definer set search_path = public as $$
declare
  a public.automacoes; passo jsonb; idx int; n int := 0; cid text; nome text;
begin
  select * into a from public.automacoes where id = p_auto;
  if a.id is null then return 0; end if;
  -- primeiro passo, a partir de p_desde, que o Mac sabe fazer
  for i in p_desde .. jsonb_array_length(a.passos) - 1 loop
    passo := a.passos->i;
    idx := i;
    exit when public._passo_no_mac(passo->>'agente_id', passo->>'acao');
    passo := null;
  end loop;
  if passo is null then return 0; end if;

  for cid in
    select x from unnest(case
      when not public._passo_por_cliente(passo->>'agente_id') then array[p_cliente]
      when p_cliente is not null then array[p_cliente]
      else array(select cl.id from public.clientes cl where coalesce((cl.data->>'excluido')::boolean, false) = false
                   and coalesce(cl.data->>'status', 'Ativo') = 'Ativo' order by cl.data->>'nome')
    end) x
  loop
    select data->>'nome' into nome from public.clientes where id = cid;
    insert into public.demandas(agente_id, cliente_id, tipo, titulo, instrucoes, entrada, prioridade, criado_por)
    values (passo->>'agente_id', cid, passo->>'acao',
            left(a.nome || coalesce(' · ' || nome, ''), 200),
            coalesce(nullif(a.descricao, ''), a.nome),
            public._entrada_automatica(passo->>'acao', cid) || coalesce(p_entrada, '{}'::jsonb)
              || jsonb_build_object('playbook', jsonb_build_object('automacao_id', a.id, 'passo', idx, 'gatilho', p_gatilho)),
            'normal', auth.uid());
    n := n + 1;
  end loop;
  if p_desde = 0 then
    update public.automacoes set ultima_execucao = now(), execucoes = execucoes + 1 where id = a.id;
  end if;
  return n;
end $$;

-- Relógio: roda a cada 5 minutos. Uma ocorrência só dispara uma vez e só se tiver acontecido há menos de 30 minutos
-- (ligar uma automação às 10h não dispara a das 9h; banco fora do ar por horas não acumula disparos).
create or replace function public.rodar_automacoes_agendadas()
returns int language plpgsql security definer set search_path = public as $$
declare a record; quando timestamptz; n int := 0;
begin
  for a in select * from public.automacoes where ativo and gatilho->>'tipo' = 'agenda' for update skip locked loop
    quando := public.agenda_ultima(a.gatilho, now());
    if quando is not null and quando > now() - interval '30 minutes'
       and (a.ultima_execucao is null or a.ultima_execucao < quando) then
      n := n + public._disparar_automacao(a.id, null, jsonb_build_object('origem', 'agenda'), 'agenda');
    end if;
  end loop;
  return n;
end $$;

-- Passo seguinte: quando um pedido de automação é entregue, o próximo passo começa com o resultado dele.
create or replace function public._automacao_proximo_passo()
returns trigger language plpgsql security definer set search_path = public as $$
declare pb jsonb := new.entrada->'playbook'; base jsonb;
begin
  if new.status = 'entregue' and old.status is distinct from 'entregue' and pb is not null and new.entrada->>'demanda_anterior' is null then
    base := (new.entrada - 'playbook' - 'resultado_do_passo_anterior')
      || jsonb_build_object('resultado_do_passo_anterior', coalesce(new.resultado, '{}'::jsonb) - 'aprendizados_oficio' - 'proposta_habilidade');
    perform public._disparar_automacao((pb->>'automacao_id')::uuid, new.cliente_id, base, pb->>'gatilho', (pb->>'passo')::int + 1);
  end if;
  return new;
end $$;
drop trigger if exists automacao_proximo_passo on public.demandas;
create trigger automacao_proximo_passo after update of status on public.demandas
  for each row execute function public._automacao_proximo_passo();

-- Ajuste pedido pelo cliente no portal: dispara as automações "ajuste_portal" (o Redator reescreve o mesmo post).
create or replace function public._automacao_ajuste_portal()
returns trigger language plpgsql security definer set search_path = public as $$
declare p record; a record;
begin
  if new.data->>'lado' <> 'cliente' then return new; end if;
  select id, cliente_id, data into p from public.posts where id = new.post_id;
  if p.id is null or p.data->>'status' <> 'Ajuste' then return new; end if;
  -- já tem um pedido de ajuste deste post esperando ou em produção: não cria outro
  if exists (select 1 from public.demandas where entrada->>'post_id' = p.id and entrada ? 'ajuste_pedido'
             and status in ('na_fila', 'em_producao', 'aguardando_cota')) then return new; end if;
  for a in select id from public.automacoes where ativo and gatilho->>'tipo' = 'ajuste_portal' loop
    perform public._disparar_automacao(a.id, p.cliente_id, jsonb_build_object(
      'post_id', p.id, 'post_atual', p.data, 'ajuste_pedido', coalesce(new.data->>'texto', 'Pedido de ajuste.'),
      'origem', 'cliente pediu ajuste no portal'), 'ajuste_portal');
  end loop;
  return new;
end $$;
drop trigger if exists automacao_ajuste_portal on public.post_conversa;
create trigger automacao_ajuste_portal after insert on public.post_conversa
  for each row execute function public._automacao_ajuste_portal();

-- Pelo portal: "Executar agora" e gatilhos do CRM. Quem pode: área Agentes (executar) ou a equipe (eventos do CRM).
create or replace function public.automacao_executar(p_automacao uuid, p_cliente text default null)
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public.acesso('agentes', true) then raise exception 'sem_permissao'; end if;
  return public._disparar_automacao(p_automacao, nullif(p_cliente, ''), jsonb_build_object('origem', 'execução manual'), 'manual');
end $$;

create or replace function public.automacoes_evento(p_gatilho text, p_cliente text default null, p_entrada jsonb default '{}'::jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare a record; n int := 0;
begin
  if not public.is_team() then raise exception 'sem_permissao'; end if;
  if p_gatilho not in ('oportunidade_criada', 'oportunidade_ganha') then raise exception 'gatilho invalido'; end if;
  for a in select id from public.automacoes where ativo and gatilho->>'tipo' = p_gatilho loop
    n := n + public._disparar_automacao(a.id, nullif(p_cliente, ''), coalesce(p_entrada, '{}'::jsonb), p_gatilho);
  end loop;
  return n;
end $$;

revoke all on function public._passo_no_mac(text, text), public._passo_por_cliente(text), public._entrada_automatica(text, text),
  public._disparar_automacao(uuid, text, jsonb, text, int), public.rodar_automacoes_agendadas(),
  public._automacao_proximo_passo(), public._automacao_ajuste_portal() from public, anon, authenticated;
revoke all on function public.automacao_executar(uuid, text), public.automacoes_evento(text, text, jsonb) from public, anon;
grant execute on function public.automacao_executar(uuid, text), public.automacoes_evento(text, text, jsonb) to authenticated;
grant execute on function public.agenda_ultima(jsonb, timestamptz) to authenticated;

-- Automações prontas: agenda no formato novo; Calendário só com o Estrategista (ele já entrega os posts completos;
-- o Redator criaria os posts em dobro); o Revisor sai dos passos porque já confere toda entrega do Mac.
update public.automacoes set gatilho = '{"tipo":"agenda","frequencia":"mensal","dia":20,"hora":"09:00","detalhe":"Dia 20, 09:00"}',
  passos = '[{"acao":"gerar_calendario","agente_id":"estrategista","autonomia":"aprovar"}]'
 where nome = 'Calendário do mês seguinte' and gatilho->>'frequencia' is null;
update public.automacoes set gatilho = '{"tipo":"agenda","frequencia":"mensal","dia":1,"hora":"08:00","detalhe":"Dia 1, 08:00"}'
 where nome = 'Cobrança mensal' and gatilho->>'frequencia' is null;
update public.automacoes set gatilho = '{"tipo":"agenda","frequencia":"semanal","diaSemana":1,"hora":"08:30","detalhe":"Segunda, 08:30"}'
 where nome = 'Relatório semanal ao cliente' and gatilho->>'frequencia' is null;
update public.automacoes set passos = (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(passos) p where p->>'acao' <> 'revisar_compliance');

-- Relógio a cada 5 minutos.
select cron.unschedule(jobid) from cron.job where jobname = 'spectra-automacoes';
select cron.schedule('spectra-automacoes', '*/5 * * * *', 'select public.rodar_automacoes_agendadas()');
