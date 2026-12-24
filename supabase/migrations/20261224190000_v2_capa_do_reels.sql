-- Capa automática dos Reels (pedido do Pedro, 24/12/2026).
-- Quando o vídeo editado entra num post de Reels, o Designer cria a capa a partir de um quadro dele. A capa passa por Aprovações junto com o vídeo
-- e vai com ele na publicação (cover_url, que a função meta-publicar já manda ao Instagram).
-- No post: etapas.midia.capa = { id, nome, video }, em que video é a mídia de onde ela saiu, e etapas.midia.capaId = capa.id.
-- Nenhuma tabela nova e nenhum post existente muda. Atualizar o Mac (verificador 1.16.0) ANTES desta migração: o antigo não sabe tirar quadros do vídeo.
-- Para desfazer: drop trigger diretor_passa_capa on posts; drop trigger envio_espera_capa on meta_envios; recriar _cliente_ve de 20261222032750.

-- O vídeo do Reels: o post é Reels do feed e a mídia é um vídeo só. Senão, null.
create or replace function public._video_do_reels(d jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when d->>'formato' = 'Reels' and coalesce(d->>'canal', 'Feed') <> 'Stories'
      and jsonb_typeof(d->'etapas'->'midia'->'itens') = 'array' and jsonb_array_length(d->'etapas'->'midia'->'itens') = 1
      and (m->>'tipo' like 'video/%' or m->>'id' ~* '\.(mp4|mov|m4v)$')
    then jsonb_build_object('id', m->>'id', 'nome', coalesce(m->>'nome', ''), 'tipo', coalesce(m->>'tipo', '')) end
  from (select d->'etapas'->'midia'->'itens'->0 m) x;
$$;

-- Capa sendo feita, ou pronta esperando decisão.
create or replace function public._capa_em_andamento(p_post text)
returns boolean language sql stable security definer set search_path = public as $$
  select public._post_em_andamento(p_post, array['criar_capa']);
$$;

create or replace function public._passo_no_mac(p_agente text, p_acao text)
returns boolean language sql immutable as $$
  select (p_agente, p_acao) in (
    ('redator','escrever_post'), ('redator','reescrever_com_feedback'),
    ('estrategista','gerar_calendario'), ('estrategista','gerar_briefing'), ('estrategista','gerar_analise'),
    ('estrategista','buscar_datas'), ('estrategista','extrair_memoria'),
    ('espiao','sugerir_concorrentes'), ('espiao','estudar_concorrentes'),
    ('designer','criar_arte'), ('designer','criar_capa'), ('designer','criar_logo'), ('designer','criar_kit_visual'), ('designer','estruturar_perfil'),
    ('gerente','planejar_semana'), ('financeiro','preparar_cobranca'),
    ('editor_video','preparar_pedido'), ('analista','analisar_resultados'));
$$;

update public.agentes set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"criar_capa": "aprovar"}'::jsonb where id = 'designer';

create or replace function public._entrada_do_post(p_id text, p_data jsonb, p_acao text, p_etapas jsonb, p_ajuste text)
returns jsonb language sql stable set search_path = public as $$
  with x as (select jsonb_build_object('titulo', p_data->>'titulo', 'data', p_data->>'data', 'hora', p_data->>'hora', 'canal', p_data->>'canal', 'formato', p_data->>'formato',
      'tema', p_data->'etapas'->'tema'->>'texto', 'roteiro', p_data->'etapas'->'roteiro'->>'texto',
      'direcao', p_data->'etapas'->'direcao'->>'texto', 'legenda', p_data->'etapas'->'legenda'->>'texto') resumo)
  select jsonb_build_object('post_id', p_id)
    || case when p_acao = 'criar_capa' then jsonb_build_object('post', x.resumo, 'etapas', '["midia"]'::jsonb, 'video', public._video_do_reels(p_data))
         when p_acao = 'criar_arte' then jsonb_build_object('post', x.resumo, 'etapas', '["midia"]'::jsonb) else jsonb_build_object('post_atual', p_data) end
    || case when p_acao = 'criar_arte' and jsonb_typeof(p_data->'material') = 'object' then jsonb_build_object('material', p_data->'material') else '{}'::jsonb end
    || case when p_acao not in ('criar_arte', 'criar_capa') and jsonb_typeof(p_etapas) = 'array' and jsonb_array_length(p_etapas) > 0 then jsonb_build_object('etapas', p_etapas) else '{}'::jsonb end
    || case when coalesce(p_ajuste, '') = '' then '{}'::jsonb
         when p_acao = 'criar_capa' then jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('artes',
           case when p_data->'etapas'->'midia'->'capa'->>'id' is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('id', p_data->'etapas'->'midia'->'capa'->>'id', 'nome', 'Capa do Reels')) end))
         when p_acao = 'criar_arte' then jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('artes',
           coalesce((select jsonb_agg(jsonb_build_object('id', m->>'id', 'nome', coalesce(m->>'nome', 'arte'))) from jsonb_array_elements(coalesce(p_data->'etapas'->'midia'->'itens', '[]'::jsonb)) m), '[]'::jsonb)))
         else jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('posts', jsonb_build_array(x.resumo))) end
  from x;
$$;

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

    if coalesce(t->>'post_id', '') <> '' and acao in ('escrever_post', 'reescrever_com_feedback', 'criar_arte', 'criar_capa') then
      select id, cliente_id, data into p from public.posts where id = t->>'post_id';
      if p.id is null or p.cliente_id is distinct from cid then raise exception 'post nao encontrado neste cliente'; end if;
      if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(t->'etapas') = 'array' then t->'etapas' else '[]'::jsonb end) e
                  where e #>> '{}' not in ('tema', 'roteiro', 'direcao', 'midia', 'legenda')) then raise exception 'etapa desconhecida'; end if;
      if acao = 'criar_capa' then
        if public._video_do_reels(p.data) is null then raise exception 'a capa precisa do video editado do Reels neste post'; end if;
        if public._capa_em_andamento(p.id) then raise exception 'ja existe uma capa deste post em andamento ou esperando aprovacao'; end if;
      end if;
      ent := public._entrada_do_post(p.id, p.data, acao, t->'etapas', left(t->>'ajuste', 4000));
    elsif acao = 'criar_capa' then raise exception 'a capa e sempre de um Reels que ja existe: faltou o post';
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

-- O vídeo entrou, saiu ou foi trocado.
create or replace function public._diretor_passa_capa() returns trigger
language plpgsql security definer set search_path = public as $$
declare v jsonb := public._video_do_reels(new.data); antes jsonb; capa jsonb := new.data->'etapas'->'midia'->'capa'; capa_antes jsonb;
begin
  if tg_op = 'UPDATE' then antes := public._video_do_reels(old.data); capa_antes := old.data->'etapas'->'midia'->'capa'; end if;

  -- Vídeo trocado ou retirado: a capa do vídeo antigo não vale mais, nem a que está sendo feita, nem a que espera decisão.
  if antes is not null and v->>'id' is distinct from antes->>'id' then
    update public.demandas set status = 'cancelada', atualizado_em = now()
     where tipo = 'criar_capa' and entrada->>'post_id' = new.id and status in ('na_fila', 'em_producao', 'aguardando_cota', 'erro');
    update public.demandas d set retorno_em = now() from public.aprovacoes a -- não há o que o Designer aprender com isto
     where a.id = d.aprovacao_id and a.status = 'pendente' and d.tipo = 'criar_capa' and d.entrada->>'post_id' = new.id;
    update public.aprovacoes set status = 'rejeitado', feedback = 'O vídeo deste Reels foi trocado.', decidido_por = auth.uid(), decidido_em = now()
     where tipo = 'criar_capa' and status = 'pendente' and conteudo->>'post_id' = new.id;
    update public.agente_execucoes set status = 'cancelada' where acao = 'criar_capa' and status = 'aguardando_aprovacao' and entrada->>'post_id' = new.id;
  -- A equipe pôs uma capa própria enquanto outra estava sendo feita: vale a da equipe.
  elsif capa->>'id' is not null and capa->>'id' is distinct from capa_antes->>'id' then
    update public.demandas set status = 'cancelada', atualizado_em = now()
     where tipo = 'criar_capa' and entrada->>'post_id' = new.id and status in ('na_fila', 'em_producao', 'aguardando_cota');
  end if;

  if v is not null and v->>'id' is distinct from antes->>'id' and capa->>'video' is distinct from v->>'id'
     and coalesce(new.data->>'publicacao', '') not in ('Publicado', 'Programação automática')
     and exists (select 1 from public.agentes where id = 'diretor' and ativo)
     and not public._capa_em_andamento(new.id) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('designer', new.cliente_id, 'criar_capa', left('Capa: ' || coalesce(nullif(new.data->>'titulo', ''), 'Reels'), 200),
      'Criar a capa deste Reels a partir de um quadro do próprio vídeo.',
      public._entrada_do_post(new.id, new.data, 'criar_capa', null, null) || '{"automatico": true}', auth.uid(), 'O vídeo editado deste Reels entrou no post.');
  end if;
  return new;
exception when others then
  raise warning 'capa do post %: %', new.id, sqlerrm; -- nunca impede salvar o post
  return new;
end $$;
drop trigger if exists diretor_passa_capa on public.posts;
create trigger diretor_passa_capa after insert or update of data on public.posts for each row execute function public._diretor_passa_capa();

-- O cliente só decide quando a capa estiver pronta e decidida, para aprovar o vídeo e a capa de uma vez.
create or replace function public._cliente_ve(p_post text, d jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select bool_and(coalesce(d->'etapas'->k->>'status', '') in ('Aprovado', 'Em aprovação')) from unnest(array['tema','roteiro','direcao','midia','legenda']) k), false)
     and coalesce(jsonb_array_length(d->'etapas'->'midia'->'itens'), 0) > 0
     and not exists (select 1 from public.aprovacoes a where a.status = 'pendente' and a.conteudo->>'post_id' = p_post)
     and not public._capa_em_andamento(p_post);
$$;

-- Um Reels não vai para a publicação sem a capa que ainda está a caminho. "Seguir sem capa", no post, cancela o pedido e libera.
create or replace function public._envio_espera_capa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.formato = 'reels' and public._capa_em_andamento(new.post_id) then raise exception 'a capa deste Reels ainda está sendo feita ou espera aprovação'; end if;
  return new;
end $$;
drop trigger if exists envio_espera_capa on public.meta_envios;
create trigger envio_espera_capa before insert on public.meta_envios for each row execute function public._envio_espera_capa();

revoke all on function public._video_do_reels(jsonb), public._capa_em_andamento(text), public._diretor_passa_capa(), public._envio_espera_capa() from public, anon, authenticated;
