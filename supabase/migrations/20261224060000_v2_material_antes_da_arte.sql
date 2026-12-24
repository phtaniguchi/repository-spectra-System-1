-- A arte só começa com o material do post confirmado (pedido do Pedro, 24/12/2026).
-- Antes, aprovar os textos já pedia a arte ao Designer, mesmo sem as fotos na plataforma.
-- Agora o post precisa de data.material: { fotos: [{ id, nome, tipo }], em }, com pelo menos uma foto. Sem exceção.
-- O pedido leva as fotos daquele post, para o Designer não escolher entre todas as do cliente.
-- Só troca duas funções; não muda nenhum post nem pedido existente.

create or replace function public._entrada_do_post(p_id text, p_data jsonb, p_acao text, p_etapas jsonb, p_ajuste text)
returns jsonb language sql immutable set search_path = public as $$
  with x as (select jsonb_build_object('titulo', p_data->>'titulo', 'data', p_data->>'data', 'hora', p_data->>'hora', 'canal', p_data->>'canal', 'formato', p_data->>'formato',
      'tema', p_data->'etapas'->'tema'->>'texto', 'roteiro', p_data->'etapas'->'roteiro'->>'texto',
      'direcao', p_data->'etapas'->'direcao'->>'texto', 'legenda', p_data->'etapas'->'legenda'->>'texto') resumo)
  select jsonb_build_object('post_id', p_id)
    || case when p_acao = 'criar_arte' then jsonb_build_object('post', x.resumo, 'etapas', '["midia"]'::jsonb) else jsonb_build_object('post_atual', p_data) end
    || case when p_acao = 'criar_arte' and jsonb_typeof(p_data->'material') = 'object' then jsonb_build_object('material', p_data->'material') else '{}'::jsonb end
    || case when p_acao <> 'criar_arte' and jsonb_typeof(p_etapas) = 'array' and jsonb_array_length(p_etapas) > 0 then jsonb_build_object('etapas', p_etapas) else '{}'::jsonb end
    || case when coalesce(p_ajuste, '') = '' then '{}'::jsonb
         when p_acao = 'criar_arte' then jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('artes',
           coalesce((select jsonb_agg(jsonb_build_object('id', m->>'id', 'nome', coalesce(m->>'nome', 'arte'))) from jsonb_array_elements(coalesce(p_data->'etapas'->'midia'->'itens', '[]'::jsonb)) m), '[]'::jsonb)))
         else jsonb_build_object('ajuste_pedido', p_ajuste, 'entrega_anterior', jsonb_build_object('posts', jsonb_build_array(x.resumo))) end
  from x;
$$;

create or replace function public._diretor_passa_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare e jsonb := new.data->'etapas'; antes jsonb := old.data->'etapas'; textos boolean; textos_antes boolean; com_direcao boolean;
  mat jsonb := new.data->'material'; mat_antes jsonb := old.data->'material'; tem boolean; pronto boolean; pronto_antes boolean;
begin
  if (e is not distinct from antes and mat is not distinct from mat_antes) or not exists (select 1 from public.agentes where id = 'diretor' and ativo) then return new; end if;
  textos := coalesce(e->'tema'->>'status' = 'Aprovado' and e->'roteiro'->>'status' = 'Aprovado' and e->'direcao'->>'status' = 'Aprovado'
    and (e->'legenda'->>'status' = 'Aprovado' or new.data->>'canal' = 'Stories'), false);
  textos_antes := coalesce(antes->'tema'->>'status' = 'Aprovado' and antes->'roteiro'->>'status' = 'Aprovado' and antes->'direcao'->>'status' = 'Aprovado'
    and (antes->'legenda'->>'status' = 'Aprovado' or old.data->>'canal' = 'Stories'), false);

  -- O material vale quando a equipe enviou e confirmou as fotos deste post.
  tem := jsonb_typeof(mat->'fotos') = 'array' and mat->'fotos' <> '[]'::jsonb;
  pronto := textos and coalesce(tem, false);
  pronto_antes := textos_antes and coalesce(tem, false) and mat is not distinct from mat_antes;

  -- Material trocado com a arte ainda na fila: o pedido leva o material novo.
  if tem and mat is distinct from mat_antes then
    update public.demandas set entrada = entrada || jsonb_build_object('material', mat), atualizado_em = now()
     where tipo = 'criar_arte' and status = 'na_fila' and entrada->>'post_id' = new.id;
  end if;

  -- Textos aprovados E material confirmado, com o post sem mídia: o Designer faz a arte. Reels não: o vídeo depende de gravação.
  if pronto and not pronto_antes and coalesce(new.data->>'formato', '') <> 'Reels'
     and coalesce(jsonb_array_length(e->'midia'->'itens'), 0) = 0 and coalesce(e->'midia'->>'status', '') <> 'Aprovado'
     and not public._post_em_andamento(new.id, array['criar_arte']) then
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('designer', new.cliente_id, 'criar_arte', left('Arte: ' || coalesce(nullif(new.data->>'titulo', ''), 'post'), 200),
      format('Criar a arte deste post (%s, %s) seguindo a direção de arte e o roteiro aprovados.', new.data->>'formato', new.data->>'canal'),
      public._entrada_do_post(new.id, new.data, 'criar_arte', null, null) || '{"automatico": true}', auth.uid(), 'Textos aprovados e material confirmado.');
  end if;

  -- Tema aprovado, sem roteiro e sem legenda: o Redator escreve o que falta. A direção que veio do calendário fica como está.
  if e->'tema'->>'status' = 'Aprovado' and antes->'tema'->>'status' is distinct from 'Aprovado'
     and coalesce(trim(e->'roteiro'->>'texto'), '') = '' and coalesce(trim(e->'legenda'->>'texto'), '') = ''
     and not (coalesce(e->'roteiro'->>'status', '') = 'Aprovado' or coalesce(e->'legenda'->>'status', '') = 'Aprovado')
     and not public._post_em_andamento(new.id, array['escrever_post', 'reescrever_com_feedback']) then
    com_direcao := coalesce(trim(e->'direcao'->>'texto'), '') <> '' or coalesce(e->'direcao'->>'status', '') = 'Aprovado';
    insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
    values ('redator', new.cliente_id, 'escrever_post', left('Textos: ' || coalesce(nullif(new.data->>'titulo', ''), 'post'), 200),
      case when com_direcao then 'Escreva o roteiro completo e a legenda deste post a partir do tema e da direção. Devolva um post só e mantenha o tema e a direção como estão.'
        else 'Escreva o roteiro, a direção e a legenda deste post a partir do tema aprovado. Devolva um post só e mantenha o tema como está.' end,
      public._entrada_do_post(new.id, new.data, 'escrever_post', case when com_direcao then '["roteiro", "legenda"]'::jsonb else '["roteiro", "direcao", "legenda"]'::jsonb end, null) || '{"automatico": true}',
      auth.uid(), 'O tema deste post foi aprovado e faltavam o roteiro e a legenda.');
  end if;
  return new;
exception when others then
  raise warning 'passagem automatica do post %: %', new.id, sqlerrm; -- nunca impede salvar o post
  return new;
end $$;
