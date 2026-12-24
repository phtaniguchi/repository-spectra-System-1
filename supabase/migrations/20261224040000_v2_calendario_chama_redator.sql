-- Calendário aprovado chama o Redator.
-- O Estrategista entrega cada post com tema e direção. A regra antiga só chamava o Redator quando a direção também
-- estava vazia, então os posts do calendário ficavam sem roteiro e sem legenda.
-- Também tira da lista de gravação o Reels cujo roteiro está vazio.
-- Só troca duas funções; não muda nenhum post nem pedido existente.

create or replace function public._diretor_passa_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare e jsonb := new.data->'etapas'; antes jsonb := old.data->'etapas'; textos boolean; textos_antes boolean; com_direcao boolean;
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

create or replace function public.especialista_gravacoes(p_chave text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._especialista_chave(p_chave);
  return coalesce((select jsonb_agg(x.j) from (
    select jsonb_build_object('id', p.id, 'cliente', c.data->>'nome', 'titulo', p.data->>'titulo', 'data', p.data->>'data',
             'roteiro', p.data->'etapas'->'roteiro'->>'texto', 'direcao', p.data->'etapas'->'direcao'->>'texto', 'edicao', p.data->'etapas'->'direcao'->>'edicao') j
      from public.posts p join public.clientes c on c.id = p.cliente_id
     where p.data->>'formato' = 'Reels' and p.data->'etapas'->'roteiro'->>'status' = 'Aprovado'
       and coalesce(trim(p.data->'etapas'->'roteiro'->>'texto'), '') <> ''
       and coalesce(p.data->'etapas'->'midia'->>'status', '') <> 'Aprovado' and coalesce(p.data->>'publicacao', '') <> 'Publicado'
       and coalesce(p.data->>'data', '9999') >= to_char(now() - interval '60 days', 'YYYY-MM-DD')
       and not coalesce((c.data->>'excluido')::boolean, false)
     order by p.data->>'data' limit 200) x), '[]'::jsonb);
end $$;
