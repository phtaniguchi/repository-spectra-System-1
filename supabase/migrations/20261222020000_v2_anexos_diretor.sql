-- Arquivos anexados ao pedido (barra do Quartel-general) chegam a quem o Diretor escolher.
-- Só troca a função diretor_distribuir: cada parte passa a levar os anexos do pedido. Nenhuma tabela ou dado muda.
create or replace function public.diretor_distribuir(p_chave text, p_demanda uuid, p_saida jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  k public.especialistas_chaves; d public.demandas; t jsonb; p record; mat jsonb;
  ag text; acao text; cid text; ent jsonb; n int := 0; ap uuid; ultima uuid; r record;
  tarefas jsonb := case when jsonb_typeof(p_saida->'tarefas') = 'array' then p_saida->'tarefas' else '[]'::jsonb end;
  memorias jsonb := case when jsonb_typeof(p_saida->'memorias') = 'array' then p_saida->'memorias' else '[]'::jsonb end;
  anexos jsonb;
  pergunta text := left(trim(coalesce(p_saida->>'pergunta', '')), 1000);
begin
  k := public._especialista_chave(p_chave);
  if jsonb_typeof(p_saida) is distinct from 'object' or pg_column_size(p_saida) > 200000 then raise exception 'distribuicao invalida'; end if;
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.agente_id <> 'diretor' or d.status <> 'em_producao' then raise exception 'pedido nao esta com o Diretor'; end if;
  if coalesce((d.entrada->>'so_observacao')::boolean, false) then tarefas := '[]'::jsonb; end if;
  -- Arquivos enviados com o pedido: seguem para todas as partes, só com os campos conhecidos.
  select jsonb_agg(jsonb_build_object('id', x->>'id', 'nome', left(x->>'nome', 200), 'tipo', left(x->>'tipo', 100))) into anexos
    from (select x from jsonb_array_elements(case when jsonb_typeof(d.entrada->'anexos') = 'array' then d.entrada->'anexos' else '[]'::jsonb end) x
           where x->>'id' ~ '^[A-Za-z0-9._-]{1,200}$' limit 10) t;
  if jsonb_array_length(tarefas) > 8 then raise exception 'mais de 8 tarefas num pedido'; end if;
  if jsonb_array_length(memorias) > 10 then raise exception 'mais de 10 observacoes num pedido'; end if;

  if pergunta <> '' and jsonb_array_length(tarefas) = 0 and jsonb_array_length(memorias) = 0 then
    update public.demandas set status = 'aguardando_resposta', resultado = p_saida, tentativas = 0, erro = null, atualizado_em = now() where id = d.id;
    return 0;
  end if;
  if jsonb_array_length(tarefas) = 0 and jsonb_array_length(memorias) = 0 and coalesce(trim(p_saida->>'aviso'), '') = '' then
    raise exception 'o Diretor nao distribuiu nada nem explicou o motivo'; end if;

  for t in select * from jsonb_array_elements(tarefas) loop
    ag := t->>'agente'; acao := t->>'tipo';
    if not coalesce(public._passo_no_mac(ag, acao), false) then raise exception 'tarefa que ninguem faz: % / %', ag, acao; end if;
    -- Pedido feito dentro de um cliente fica nesse cliente.
    cid := coalesce(d.cliente_id, nullif(t->>'cliente_id', ''));
    if cid is null and public._passo_por_cliente(ag) then raise exception 'faltou dizer o cliente da tarefa de %', ag; end if;
    if cid is not null and not exists (select 1 from public.clientes c where c.id = cid and coalesce((c.data->>'excluido')::boolean, false) = false) then raise exception 'cliente nao encontrado'; end if;
    if coalesce(trim(t->>'instrucoes'), '') = '' then raise exception 'tarefa sem instrucoes'; end if;

    if coalesce(t->>'post_id', '') <> '' and acao in ('escrever_post', 'reescrever_com_feedback', 'criar_arte') then
      select id, cliente_id, data into p from public.posts where id = t->>'post_id';
      if p.id is null or p.cliente_id is distinct from cid then raise exception 'post nao encontrado neste cliente'; end if;
      if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(t->'etapas') = 'array' then t->'etapas' else '[]'::jsonb end) e
                  where e #>> '{}' not in ('tema', 'roteiro', 'direcao', 'midia', 'legenda')) then raise exception 'etapa desconhecida'; end if;
      ent := public._entrada_do_post(p.id, p.data, acao, t->'etapas', left(t->>'ajuste', 4000));
    else
      -- Sem o aviso de "sem métricas": os números de verdade já vão no contexto do cliente.
      ent := public._entrada_automatica(acao, cid) - 'aviso';
      if acao = 'gerar_calendario' and t->'periodo'->>'inicio' ~ '^\d{4}-\d{2}-\d{2}$' and t->'periodo'->>'fim' ~ '^\d{4}-\d{2}-\d{2}$' then
        ent := ent || jsonb_build_object('periodo', jsonb_build_object('inicio', t->'periodo'->>'inicio', 'fim', t->'periodo'->>'fim'),
          'instrucao', 'Calendário do período pedido. Devolva cada post em ''posts'', com tema, roteiro, direção e legenda completos.');
      end if;
      if acao = 'gerar_analise' then
        select a.data - 'clienteId' - 'materiais' - 'prints' into mat from public.analises a where a.cliente_id = cid and a.data->>'materiais' = 'true' limit 1;
        if mat is not null then ent := ent || jsonb_build_object('materiais', mat); end if;
      end if;
    end if;

    if anexos is not null then ent := ent || jsonb_build_object('anexos', anexos); end if;
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, prioridade, criado_por, origem_id, motivo)
    values (ag, cid, acao, left(coalesce(nullif(trim(t->>'titulo'), ''), d.titulo), 200), left(t->>'instrucoes', 8000), ent, d.prioridade, d.criado_por, d.id, left(t->>'motivo', 500));
    n := n + 1;
  end loop;

  -- Observações sobre a marca: uma aprovação por cliente; só entram no cérebro depois do ok.
  if exists (select 1 from jsonb_array_elements(memorias) m where coalesce(d.cliente_id, nullif(m->>'cliente_id', '')) is null
      or coalesce(trim(m->>'texto'), '') = '' or coalesce(m->>'categoria', '') not in ('posicionamento','publico','tom','oferta','regra','compliance','aprendizado','recusa'))
    then raise exception 'observacao fora do formato'; end if;
  for r in select coalesce(d.cliente_id, m->>'cliente_id') cliente, jsonb_agg(jsonb_build_object('categoria', m->>'categoria', 'texto', left(trim(m->>'texto'), 1000))) itens
             from jsonb_array_elements(memorias) m group by 1 loop
    if not exists (select 1 from public.clientes c where c.id = r.cliente and coalesce((c.data->>'excluido')::boolean, false) = false) then raise exception 'cliente nao encontrado'; end if;
    insert into public.aprovacoes (agente_id, cliente_id, tipo, titulo, resumo, conteudo, prioridade)
    values ('diretor', r.cliente, 'registrar_observacao', 'Guardar no cérebro da marca', 'Observação sua, escrita como regra. Ao aprovar, todos os agentes passam a seguir.',
            jsonb_build_object('titulo', 'Guardar no cérebro da marca', 'memorias', r.itens), d.prioridade)
    returning id into ap;
    ultima := ap;
  end loop;

  update public.demandas set status = 'entregue', entregue_em = now(), resultado = p_saida, aprovacao_id = ultima, erro = null, atualizado_em = now() where id = d.id;
  return n;
end $$;
