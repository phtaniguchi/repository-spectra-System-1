-- Agente Diretor: o centro da operação.
-- A equipe pede tudo a ele (tarefa ou observação, em texto livre). No Mac, ele lê o pedido e devolve a distribuição;
-- aqui o banco confere e cria os pedidos dos especialistas. O Diretor não escreve, não cria arte e não aprova.
-- Também faz as passagens automáticas: textos aprovados → arte; tema aprovado sem textos → textos;
-- briefing respondido → regras da marca e análise. Tudo o que nasce aqui continua parando na fila de aprovação.
-- Pausar o Diretor na Central de agentes desliga as passagens automáticas.

-- 1. O agente e a ligação entre o pedido e as partes dele
insert into public.agentes (id, nome, funcao, descricao, ferramentas, autonomia, ativo, prompt_sistema, cor)
values ('diretor', 'Diretor', 'Centro da operação', 'Recebe tarefas e observações, decide quem faz e repassa ao especialista certo.',
        '{}', '{"distribuir": "sozinho"}', true, 'As regras do Diretor ficam na pasta dele, no Mac.', '#15131D')
on conflict (id) do nothing;

alter table public.demandas add column if not exists origem_id uuid references public.demandas(id) on delete set null;
alter table public.demandas add column if not exists motivo text;
create index if not exists demandas_origem_idx on public.demandas (origem_id) where origem_id is not null;
alter table public.demandas drop constraint if exists demandas_status_check;
alter table public.demandas add constraint demandas_status_check
  check (status in ('na_fila','em_producao','entregue','erro','aguardando_cota','aguardando_resposta','cancelada'));

-- 2. O que o especialista recebe quando a tarefa é de um post que já existe (o conteúdo vem sempre do banco)
create or replace function public._entrada_do_post(p_id text, p_data jsonb, p_acao text, p_etapas jsonb, p_ajuste text)
returns jsonb language sql immutable set search_path = public as $$
  with x as (select jsonb_build_object('titulo', p_data->>'titulo', 'data', p_data->>'data', 'hora', p_data->>'hora', 'canal', p_data->>'canal', 'formato', p_data->>'formato',
      'tema', p_data->'etapas'->'tema'->>'texto', 'roteiro', p_data->'etapas'->'roteiro'->>'texto',
      'direcao', p_data->'etapas'->'direcao'->>'texto', 'legenda', p_data->'etapas'->'legenda'->>'texto') resumo)
  select jsonb_build_object('post_id', p_id)
    || case when p_acao = 'criar_arte' then jsonb_build_object('post', x.resumo, 'etapas', '["midia"]'::jsonb) else jsonb_build_object('post_atual', p_data) end
    || case when p_acao <> 'criar_arte' and jsonb_typeof(p_etapas) = 'array' and jsonb_array_length(p_etapas) > 0 then jsonb_build_object('etapas', p_etapas) else '{}'::jsonb end
    || case when coalesce(p_ajuste, '') = '' then '{}'::jsonb
         when p_acao = 'criar_arte' then jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('artes',
           coalesce((select jsonb_agg(jsonb_build_object('id', m->>'id', 'nome', coalesce(m->>'nome', 'arte'))) from jsonb_array_elements(coalesce(p_data->'etapas'->'midia'->'itens', '[]'::jsonb)) m), '[]'::jsonb)))
         else jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('posts', jsonb_build_array(x.resumo))) end
  from x;
$$;

-- Já existe alguém trabalhando nisto, ou uma entrega esperando decisão?
create or replace function public._post_em_andamento(p_post text, p_tipos text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.demandas d left join public.aprovacoes a on a.id = d.aprovacao_id
    where d.entrada->>'post_id' = p_post and d.tipo = any(p_tipos)
      and (d.status in ('na_fila', 'em_producao', 'aguardando_cota') or (d.status = 'entregue' and a.status = 'pendente')));
$$;

-- 3. O que o Diretor precisa saber para distribuir: quem está na equipe, clientes e posts próximos
create or replace function public.diretor_contexto(p_chave text, p_demanda uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d public.demandas; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.agente_id <> 'diretor' or d.status <> 'em_producao' then raise exception 'pedido nao esta com o Diretor'; end if;
  return jsonb_build_object(
    'pausados', coalesce((select jsonb_agg(id) from public.agentes where not ativo), '[]'::jsonb),
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.data->>'nome', 'segmento', c.data->>'segmento') order by c.data->>'nome')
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

-- 4. O Diretor devolve a distribuição. Tudo ou nada: se uma parte não vale, nenhuma é criada.
-- p_saida: { resumo, pergunta?, aviso?, tarefas: [{ agente, tipo, cliente_id?, titulo, instrucoes, motivo, post_id?, etapas?, ajuste?, periodo? }],
--            memorias: [{ cliente_id?, categoria, texto }] }
create or replace function public.diretor_distribuir(p_chave text, p_demanda uuid, p_saida jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  k public.especialistas_chaves; d public.demandas; t jsonb; p record; mat jsonb;
  ag text; acao text; cid text; ent jsonb; n int := 0; ap uuid; ultima uuid; r record;
  tarefas jsonb := case when jsonb_typeof(p_saida->'tarefas') = 'array' then p_saida->'tarefas' else '[]'::jsonb end;
  memorias jsonb := case when jsonb_typeof(p_saida->'memorias') = 'array' then p_saida->'memorias' else '[]'::jsonb end;
  pergunta text := left(trim(coalesce(p_saida->>'pergunta', '')), 1000);
begin
  k := public._especialista_chave(p_chave);
  if jsonb_typeof(p_saida) is distinct from 'object' or pg_column_size(p_saida) > 200000 then raise exception 'distribuicao invalida'; end if;
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.agente_id <> 'diretor' or d.status <> 'em_producao' then raise exception 'pedido nao esta com o Diretor'; end if;
  if coalesce((d.entrada->>'so_observacao')::boolean, false) then tarefas := '[]'::jsonb; end if;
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

-- 5. Passagens automáticas dos posts
create or replace function public._diretor_passa_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare e jsonb := new.data->'etapas'; antes jsonb := old.data->'etapas'; textos boolean; textos_antes boolean;
begin
  if e is not distinct from antes or not exists (select 1 from public.agentes where id = 'diretor' and ativo) then return new; end if;
  textos := coalesce(e->'tema'->>'status' = 'Aprovado' and e->'roteiro'->>'status' = 'Aprovado' and e->'direcao'->>'status' = 'Aprovado'
    and (e->'legenda'->>'status' = 'Aprovado' or new.data->>'canal' = 'Stories'), false);
  textos_antes := coalesce(antes->'tema'->>'status' = 'Aprovado' and antes->'roteiro'->>'status' = 'Aprovado' and antes->'direcao'->>'status' = 'Aprovado'
    and (antes->'legenda'->>'status' = 'Aprovado' or old.data->>'canal' = 'Stories'), false);

  -- Textos aprovados e post sem mídia: o Designer faz a arte. Reels não: o vídeo depende de gravação.
  if textos and not textos_antes and coalesce(new.data->>'formato', '') <> 'Reels'
     and coalesce(jsonb_array_length(e->'midia'->'itens'), 0) = 0 and coalesce(e->'midia'->>'status', '') <> 'Aprovado'
     and not public._post_em_andamento(new.id, array['criar_arte']) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('designer', new.cliente_id, 'criar_arte', left('Arte: ' || coalesce(nullif(new.data->>'titulo', ''), 'post'), 200),
      format('Criar a arte deste post (%s, %s) seguindo a direção de arte e o roteiro aprovados.', new.data->>'formato', new.data->>'canal'),
      public._entrada_do_post(new.id, new.data, 'criar_arte', null, null) || '{"automatico": true}', auth.uid(), 'Os textos deste post foram aprovados.');
  end if;

  -- Tema aprovado e nada escrito ainda: o Redator escreve.
  if e->'tema'->>'status' = 'Aprovado' and antes->'tema'->>'status' is distinct from 'Aprovado'
     and coalesce(trim(e->'roteiro'->>'texto'), '') = '' and coalesce(trim(e->'direcao'->>'texto'), '') = '' and coalesce(trim(e->'legenda'->>'texto'), '') = ''
     and not (e->'roteiro'->>'status' = 'Aprovado' or e->'direcao'->>'status' = 'Aprovado' or e->'legenda'->>'status' = 'Aprovado')
     and not public._post_em_andamento(new.id, array['escrever_post', 'reescrever_com_feedback']) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('redator', new.cliente_id, 'escrever_post', left('Textos: ' || coalesce(nullif(new.data->>'titulo', ''), 'post'), 200),
      'Escreva o roteiro, a direção e a legenda deste post a partir do tema aprovado. Devolva um post só e mantenha o tema como está.',
      public._entrada_do_post(new.id, new.data, 'escrever_post', '["roteiro", "direcao", "legenda"]', null) || '{"automatico": true}', auth.uid(), 'O tema deste post foi aprovado e os textos estavam vazios.');
  end if;
  return new;
exception when others then
  raise warning 'passagem automatica do post %: %', new.id, sqlerrm; -- nunca impede salvar o post
  return new;
end $$;
drop trigger if exists diretor_passa_post on public.posts;
create trigger diretor_passa_post after update of data on public.posts for each row execute function public._diretor_passa_post();

-- 6. Briefing respondido: o Estrategista tira as regras da marca e, se ainda não há análise, escreve a primeira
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
  if not exists (select 1 from public.demandas where cliente_id = cid and tipo = 'gerar_analise')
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
drop trigger if exists diretor_passa_briefing on public.briefings;
create trigger diretor_passa_briefing after insert or update of data on public.briefings for each row execute function public._diretor_passa_briefing();

-- 7. Quem pode chamar cada função
revoke all on function public._entrada_do_post(text, jsonb, text, jsonb, text), public._post_em_andamento(text, text[]),
  public._diretor_passa_post(), public._diretor_passa_briefing() from public, anon, authenticated;
revoke all on function public.diretor_contexto(text, uuid), public.diretor_distribuir(text, uuid, jsonb) from public;
grant execute on function public.diretor_contexto(text, uuid), public.diretor_distribuir(text, uuid, jsonb) to anon, authenticated;
