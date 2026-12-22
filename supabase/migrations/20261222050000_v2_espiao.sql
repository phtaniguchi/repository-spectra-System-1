-- Espião: pesquisa os concorrentes antes da estratégia (etapa 2 do fluxo automático).
-- Briefing respondido → o Espião sugere concorrentes → a equipe confirma até três em Aprovações → ele estuda os três →
-- o Estrategista escreve a análise com o estudo. O estudo é interno: fica no Onboarding e não vai ao cliente.
-- Tudo mora num documento só por cliente, em analises: id = '<cliente>-concorrentes', com concorrencia: true,
-- confirmados, confirmadosEm, estudo, estudoEm e estudoAnterior. Nenhuma tabela nova; nenhum dado existente muda.
-- Pausar o Espião na Central de agentes volta ao caminho antigo (briefing → análise).

insert into public.agentes (id, nome, funcao, descricao, ferramentas, autonomia, ativo, prompt_sistema, cor)
values ('espiao', 'Espião', 'Concorrentes e mercado', 'Pesquisa na internet, no Instagram e nos anúncios o que os concorrentes fazem e mostra o que nenhum deles está fazendo.',
        '{}', '{"sugerir_concorrentes": "aprovar", "estudar_concorrentes": "sozinho"}', true, 'As regras do Espião ficam na pasta dele, no Mac.', '#2F6F6A')
on conflict (id) do nothing;

create or replace function public._passo_no_mac(p_agente text, p_acao text)
returns boolean language sql immutable as $$
  select (p_agente, p_acao) in (
    ('redator','escrever_post'), ('redator','reescrever_com_feedback'),
    ('estrategista','gerar_calendario'), ('estrategista','gerar_briefing'), ('estrategista','gerar_analise'),
    ('estrategista','buscar_datas'), ('estrategista','extrair_memoria'),
    ('espiao','sugerir_concorrentes'), ('espiao','estudar_concorrentes'),
    ('designer','criar_arte'), ('designer','criar_kit_visual'),
    ('gerente','planejar_semana'), ('financeiro','preparar_cobranca'),
    ('editor_video','preparar_pedido'), ('analista','analisar_resultados'));
$$;
create or replace function public._passo_por_cliente(p_agente text)
returns boolean language sql immutable as $$
  select p_agente in ('redator','estrategista','espiao','designer','editor_video','analista');
$$;

-- 1. O contexto de quem planeja ganha 'concorrencia'. Corpo igual ao anterior + essa linha.
create or replace function public.especialista_pegar(p_chave text, p_agentes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; c jsonb;
begin
  k := public._especialista_chave(p_chave);

  update public.demandas set
    status = case when tentativas >= 3 then 'erro' else 'na_fila' end,
    erro = case when tentativas >= 3 then 'Parou no meio 3 vezes.' else erro end,
    atualizado_em = now()
  where status = 'em_producao' and pego_em < now() - interval '45 minutes';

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
      'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', ar.data->>'assetId', 'nome', ar.data->>'nome', 'pasta', ar.data->>'pasta') order by ar.data->>'em' desc nulls last)
          from (select * from public.arquivos x
                 where x.cliente_id = cl.id and x.data->>'assetId' is not null and x.data->>'tipo' like 'image/%'
                 order by x.data->>'em' desc nulls last limit 40) ar), '[]'::jsonb),
      -- Números reais das redes conectadas (vazio quando nenhuma conta está conectada).
      'metricas', public.meta_resumo(cl.id, coalesce(nullif(d.entrada->>'periodo_dias', '')::int, 30)),
      -- Concorrentes confirmados e o último estudo do Espião: só para quem planeja e para quem pesquisa.
      'concorrencia', case when d.agente_id in ('estrategista', 'espiao') then
        (select a.data - 'clienteId' - 'concorrencia' from public.analises a where a.id = cl.id || '-concorrentes') end
    ) into c from public.clientes cl where cl.id = d.cliente_id;
  end if;

  return jsonb_build_object(
    'id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
    'entrada', d.entrada, 'prioridade', d.prioridade, 'tentativa', d.tentativas + 1, 'cliente', c,
    'hoje', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'));
end $$;
revoke all on function public.especialista_pegar(text, text[]) from public;
grant execute on function public.especialista_pegar(text, text[]) to anon, authenticated;

-- 2. O Espião devolve o estudo. Guarda no cliente e fecha o pedido; não cria aprovação (a equipe aprova a análise que nasce dele).
-- p_estudo nulo = não havia o que estudar; o pedido fecha mesmo assim, para uma automação seguir ao próximo passo.
create or replace function public.espiao_guardar(p_chave text, p_demanda uuid, p_estudo jsonb, p_checagens jsonb default null, p_alerta boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; doc text; antes jsonb; agora text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  k := public._especialista_chave(p_chave);
  if p_estudo is not null and (jsonb_typeof(p_estudo) <> 'object' or pg_column_size(p_estudo) > 200000) then raise exception 'estudo invalido'; end if;
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.agente_id <> 'espiao' or d.tipo <> 'estudar_concorrentes' or d.status <> 'em_producao' or d.cliente_id is null then raise exception 'pedido nao esta com o Espiao'; end if;
  if p_estudo is not null then
    doc := d.cliente_id || '-concorrentes';
    select data into antes from public.analises where id = doc for update;
    if antes is null then raise exception 'cliente sem concorrentes confirmados'; end if;
    update public.analises set atualizado_em = now(), data = antes || jsonb_build_object('estudo', p_estudo, 'estudoEm', agora, 'checagens', coalesce(p_checagens, '[]'::jsonb), 'alerta', coalesce(p_alerta, false))
        || case when antes->'estudo' is not null then jsonb_build_object('estudoAnterior', antes->'estudo', 'estudoAnteriorEm', antes->>'estudoEm') else '{}'::jsonb end
     where id = doc;
  end if;
  insert into public.agente_execucoes(agente_id, cliente_id, acao, gatilho, entrada, saida, status, duracao_ms, criado_por)
  values (d.agente_id, d.cliente_id, d.tipo, 'especialista:' || k.nome, jsonb_build_object('demanda_id', d.id, 'instrucao', d.instrucoes) || d.entrada,
          coalesce(p_estudo, '{}'::jsonb), 'concluida', (extract(epoch from (now() - coalesce(d.pego_em, now()))) * 1000)::int, d.criado_por);
  update public.demandas set status = 'entregue', entregue_em = now(), resultado = coalesce(p_estudo, '{"resumo": "Sem concorrentes para estudar."}'::jsonb), erro = null, atualizado_em = now() where id = d.id;
end $$;

-- 3. Passagens: concorrentes confirmados → estudo; primeiro estudo pronto → primeira análise.
create or replace function public._diretor_passa_concorrentes() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid text := new.data->>'clienteId'; antes jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
begin
  if cid is null or new.id <> cid || '-concorrentes' or not exists (select 1 from public.agentes where id = 'diretor' and ativo) then return new; end if;

  if new.data->>'confirmadosEm' is distinct from antes->>'confirmadosEm' and jsonb_typeof(new.data->'confirmados') = 'array' and jsonb_array_length(new.data->'confirmados') > 0
     and not exists (select 1 from public.demandas where cliente_id = cid and tipo = 'estudar_concorrentes' and status in ('na_fila', 'aguardando_cota')) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('espiao', cid, 'estudar_concorrentes', 'Estudo dos concorrentes', 'Estude os concorrentes confirmados pela equipe e mostre o que nenhum deles está fazendo.',
      '{"automatico": true}', auth.uid(), 'A equipe confirmou os concorrentes.');
  end if;

  if new.data->>'estudoEm' is distinct from antes->>'estudoEm' and coalesce(new.data->>'alerta', 'false') <> 'true'
     and not exists (select 1 from public.demandas where cliente_id = cid and tipo = 'gerar_analise')
     and not exists (select 1 from public.analises where cliente_id = cid and coalesce(data->>'documento', '') <> '') then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('estrategista', cid, 'gerar_analise', 'Primeira análise do cliente', 'Escreva a análise estratégica a partir do briefing respondido e do estudo dos concorrentes.',
      jsonb_build_object('automatico', true) || coalesce((select jsonb_build_object('materiais', a.data - 'clienteId' - 'materiais' - 'prints') from public.analises a where a.cliente_id = cid and a.data->>'materiais' = 'true' limit 1), '{}'::jsonb),
      auth.uid(), 'O estudo dos concorrentes ficou pronto e ainda não havia análise.');
  end if;
  return new;
exception when others then
  raise warning 'passagem automatica dos concorrentes %: %', new.id, sqlerrm; -- nunca impede salvar
  return new;
end $$;
drop trigger if exists diretor_passa_concorrentes on public.analises;
create trigger diretor_passa_concorrentes after insert or update of data on public.analises for each row execute function public._diretor_passa_concorrentes();

-- 4. Briefing respondido: agora o Espião vem antes da análise
create or replace function public._diretor_passa_briefing() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid text := new.data->>'clienteId'; antes text := case when tg_op = 'UPDATE' then old.data->>'respostas' end;
begin
  if cid is null or length(trim(coalesce(new.data->>'respostas', ''))) < 80 or length(trim(coalesce(antes, ''))) >= 80
     or not exists (select 1 from public.agentes where id = 'diretor' and ativo) then return new; end if;
  if not exists (select 1 from public.demandas where cliente_id = cid and tipo = 'extrair_memoria') then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('estrategista', cid, 'extrair_memoria', 'Regras da marca a partir do briefing',
      'Leia o briefing e devolva em ''memorias'' as regras essenciais da marca, uma por linha, sem repetir o que já está no cérebro.', '{"automatico": true}', auth.uid(), 'O briefing foi respondido.');
  end if;
  -- Com o Espião ligado, a análise espera a pesquisa: ele sugere, a equipe confirma, ele estuda e só então ela é escrita.
  if exists (select 1 from public.agentes where id = 'espiao' and ativo)
     and not exists (select 1 from public.demandas where cliente_id = cid and tipo in ('sugerir_concorrentes', 'estudar_concorrentes', 'gerar_analise'))
     and not exists (select 1 from public.analises where cliente_id = cid and (coalesce(data->>'documento', '') <> '' or id = cid || '-concorrentes')) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('espiao', cid, 'sugerir_concorrentes', 'Concorrentes para confirmar', 'Encontre os concorrentes citados no briefing e sugira outros do mesmo segmento e região.',
      '{"automatico": true}', auth.uid(), 'O briefing foi respondido e a análise precisa conhecer os concorrentes.');
  elsif not exists (select 1 from public.demandas where cliente_id = cid and tipo in ('gerar_analise', 'sugerir_concorrentes', 'estudar_concorrentes'))
     and not exists (select 1 from public.analises where cliente_id = cid and coalesce(data->>'documento', '') <> '') then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('estrategista', cid, 'gerar_analise', 'Primeira análise do cliente', 'Escreva a análise estratégica a partir do briefing respondido.',
      jsonb_build_object('automatico', true) || coalesce((select jsonb_build_object('materiais', a.data - 'clienteId' - 'materiais' - 'prints') from public.analises a where a.cliente_id = cid and a.data->>'materiais' = 'true' limit 1), '{}'::jsonb),
      auth.uid(), 'O briefing foi respondido e ainda não havia análise.');
  end if;
  return new;
exception when others then
  raise warning 'passagem automatica do briefing %: %', new.id, sqlerrm;
  return new;
end $$;

-- 4b. O Diretor sabe quem já tem concorrentes confirmados. Corpo igual ao anterior + esse campo.
create or replace function public.diretor_contexto(p_chave text, p_demanda uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d public.demandas; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.agente_id <> 'diretor' or d.status <> 'em_producao' then raise exception 'pedido nao esta com o Diretor'; end if;
  return jsonb_build_object(
    'pausados', coalesce((select jsonb_agg(id) from public.agentes where not ativo), '[]'::jsonb),
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.data->>'nome', 'segmento', c.data->>'segmento',
        'concorrentes_confirmados', coalesce((select jsonb_array_length(x.data->'confirmados') from public.analises x where x.id = c.id || '-concorrentes' and jsonb_typeof(x.data->'confirmados') = 'array'), 0)) order by c.data->>'nome')
      from public.clientes c where coalesce((c.data->>'excluido')::boolean, false) = false and coalesce(c.data->>'status', 'Ativo') = 'Ativo'
        and (d.cliente_id is null or c.id = d.cliente_id)), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', p.id, 'cliente_id', p.cliente_id, 'titulo', p.data->>'titulo', 'data', p.data->>'data', 'formato', p.data->>'formato', 'canal', p.data->>'canal',
          'etapas', (select jsonb_object_agg(k, jsonb_build_object('situacao', v->>'status', 'preenchida', case when k = 'midia' then coalesce(jsonb_array_length(v->'itens'), 0) > 0 else coalesce(trim(v->>'texto'), '') <> '' end))
                       from jsonb_each(coalesce(p.data->'etapas', '{}'::jsonb)) e(k, v))) x
        from public.posts p
       where (d.cliente_id is null or p.cliente_id = d.cliente_id)
         and (p.id = d.entrada->>'post_id' or p.data->>'data' is null or p.data->>'data' between to_char(hoje - 15, 'YYYY-MM-DD') and to_char(hoje + 60, 'YYYY-MM-DD'))
       order by (p.id = d.entrada->>'post_id') desc nulls last, abs(coalesce(nullif(p.data->>'data', '')::date, hoje + 60) - hoje)
       limit 100) t), '[]'::jsonb));
end $$;

-- 5. Todo mês, antes do calendário novo, o Espião revê o que mudou (a automação continua ligada ou desligada como estava)
update public.automacoes set passos = '[{"acao":"estudar_concorrentes","agente_id":"espiao","autonomia":"sozinho"}]'::jsonb || passos,
  descricao = 'Todo dia 20, o Espião revê os concorrentes e o Estrategista monta o calendário do mês seguinte. O Revisor confere tudo antes da fila.'
 where nome = 'Calendário do mês seguinte' and passos->0->>'acao' = 'gerar_calendario';

-- 6. Quem pode chamar
revoke all on function public._diretor_passa_concorrentes(), public._diretor_passa_briefing(), public._passo_no_mac(text, text), public._passo_por_cliente(text) from public, anon, authenticated;
revoke all on function public.espiao_guardar(text, uuid, jsonb, jsonb, boolean) from public;
grant execute on function public.espiao_guardar(text, uuid, jsonb, jsonb, boolean) to anon, authenticated;
