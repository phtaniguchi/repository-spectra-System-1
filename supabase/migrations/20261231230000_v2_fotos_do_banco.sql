-- O agente escolhe as fotos dos carrosséis e estáticos no banco de fotos do cliente (pedido do Pedro, 31/12/2026).
-- Substitui, só para fotos, a regra de 24/12 de a equipe enviar e confirmar foto por foto em cada post. Vídeo de Reels continua no post certo.
-- 1. Textos aprovados + fotos no banco: nasce um pedido 'escolher_fotos' por cliente, com todos os posts que esperam (os seguintes entram no mesmo pedido).
-- 2. O Mac olha cada foto uma vez só e guarda a descrição em arquivos.data.olhar; as escolhas seguintes leem só o texto.
-- 3. Foto escolhida vira posts.data.material (com "agente"), e a passagem de sempre pede a arte. A arte continua indo para Aprovações.
-- 4. Nada combina: posts.data.escolha diz o que falta, e o post espera a equipe. Nenhuma arte é pedida.
-- Banco de fotos = imagens de Arquivos que não são de um post, nem de agente, nem de Marca, Contratos, Onboarding ou Usados.
-- Nenhuma tabela nova e nenhum dado existente muda. Atualizar o Mac (verificador 1.31.0) ANTES: o antigo não conhece este pedido.
-- Para desfazer: drop trigger diretor_passa_fotos on posts; drop function das nove funções abaixo.

create or replace function public._banco_de_fotos(p_cliente text)
returns setof public.arquivos language sql stable security definer set search_path = public as $$
  select * from public.arquivos a
   where a.cliente_id = p_cliente and coalesce(a.data->>'postId', '') = ''
     and a.data->>'tipo' in ('image/jpeg', 'image/png', 'image/webp')
     and a.data->>'assetId' ~ '^[A-Za-z0-9._-]{1,200}$' and a.data->>'assetId' not like 'esp-%'
     and coalesce(a.data->>'pasta', '') not in ('Marca', 'Contratos', 'Onboarding', 'Usados')
   order by a.data->>'em' desc nulls last, a.id limit 300;
$$;

-- Só pelo que está no post: textos aprovados, sem mídia e sem material.
create or replace function public._faltam_fotos(d jsonb)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(d->>'formato', '') in ('Estático', 'Carrossel')
     and coalesce(d->'etapas'->'tema'->>'status' = 'Aprovado' and d->'etapas'->'roteiro'->>'status' = 'Aprovado' and d->'etapas'->'direcao'->>'status' = 'Aprovado'
       and (d->'etapas'->'legenda'->>'status' = 'Aprovado' or d->>'canal' = 'Stories'), false)
     and coalesce(jsonb_array_length(case when jsonb_typeof(d->'etapas'->'midia'->'itens') = 'array' then d->'etapas'->'midia'->'itens' end), 0) = 0
     and coalesce(d->'etapas'->'midia'->>'status', '') <> 'Aprovado' and coalesce(d->>'publicacao', '') not in ('Publicado', 'Programação automática')
     and jsonb_typeof(d->'material') is distinct from 'object';
$$;

-- E ninguém está cuidando dele: sem foto enviada pela equipe dentro do post, sem arte e sem escolha em andamento.
create or replace function public._post_espera_fotos(p_id text, d jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select public._faltam_fotos(d)
     and not exists (select 1 from public.arquivos a where a.data->>'postId' = p_id and a.data->>'tipo' like 'image/%')
     and not public._post_em_andamento(p_id, array['criar_arte'])
     and not exists (select 1 from public.demandas x where x.tipo = 'escolher_fotos' and x.status in ('na_fila', 'em_producao', 'aguardando_cota') and x.entrada->'posts' ? p_id);
$$;

-- Junta os posts no pedido que ainda está na fila, ou abre um.
create or replace function public._pedir_fotos(p_cliente text, p_posts text[], p_auto boolean)
returns void language plpgsql security definer set search_path = public as $$
declare d public.demandas; ids jsonb;
begin
  if coalesce(cardinality(p_posts), 0) = 0 then return; end if;
  perform pg_advisory_xact_lock(hashtext('fotos:' || p_cliente));
  select * into d from public.demandas where tipo = 'escolher_fotos' and cliente_id = p_cliente and status = 'na_fila' and jsonb_array_length(entrada->'posts') < 30 order by criado_em desc limit 1 for update;
  if d.id is not null then
    select jsonb_agg(distinct x) into ids from (select jsonb_array_elements_text(d.entrada->'posts') x union select unnest(p_posts)) t;
    update public.demandas set entrada = entrada || jsonb_build_object('posts', ids), atualizado_em = now(),
      titulo = format('Escolher as fotos de %s posts', jsonb_array_length(ids)) where id = d.id;
    if not found then raise exception 'pedido mudou'; end if;
    return;
  end if;
  insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por, motivo)
  values ('designer', p_cliente, 'escolher_fotos', case when cardinality(p_posts) = 1 then 'Escolher as fotos de 1 post' else format('Escolher as fotos de %s posts', cardinality(p_posts)) end,
    'Escolher, no banco de fotos do cliente, as que combinam com cada post.',
    jsonb_build_object('posts', to_jsonb(p_posts)) || case when p_auto then '{"automatico": true}'::jsonb else '{}'::jsonb end, auth.uid(), 'Posts com os textos aprovados esperando fotos.');
end $$;

create or replace function public._diretor_passa_fotos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public._faltam_fotos(new.data) or (tg_op = 'UPDATE' and public._faltam_fotos(old.data)) then return new; end if;
  if exists (select 1 from public.agentes where id = 'diretor' and ativo) and public._post_espera_fotos(new.id, new.data)
     and exists (select 1 from public._banco_de_fotos(new.cliente_id)) then
    perform public._pedir_fotos(new.cliente_id, array[new.id], true);
  end if;
  return new;
exception when others then
  raise warning 'fotos do post %: %', new.id, sqlerrm; -- nunca impede salvar o post
  return new;
end $$;
drop trigger if exists diretor_passa_fotos on public.posts;
create trigger diretor_passa_fotos after insert or update of data on public.posts for each row execute function public._diretor_passa_fotos();

-- A tela chama ao terminar um envio de fotos (todos os posts que esperam) ou no botão de um post. Devolve quantos posts entraram.
create or replace function public.pedir_fotos(p_cliente text, p_post text default null) returns int
language plpgsql security definer set search_path = public as $$
declare ids text[];
begin
  if not public.is_team() or not (public.acesso('clientes', true) or public.acesso('arquivos', true)) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not exists (select 1 from public._banco_de_fotos(p_cliente)) then
    if p_post is null then return 0; end if;
    raise exception 'este cliente ainda não tem fotos em Arquivos';
  end if;
  select array_agg(id) into ids from (select p.id from public.posts p
    where p.cliente_id = p_cliente and (p_post is null or p.id = p_post) and public._post_espera_fotos(p.id, p.data) order by p.data->>'data' nulls last limit 30) t;
  perform public._pedir_fotos(p_cliente, ids, false);
  return coalesce(cardinality(ids), 0);
end $$;

-- O que o Mac precisa para escolher: as fotos (com o que já foi visto e em quantos posts cada uma está) e os textos dos posts.
create or replace function public.especialista_fotos(p_chave text, p_demanda uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.demandas;
begin
  perform public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.status <> 'em_producao' or d.tipo <> 'escolher_fotos' then raise exception 'demanda nao esta em producao'; end if;
  return jsonb_build_object(
    'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'arquivo', f.data->>'assetId', 'nome', f.data->>'nome', 'pasta', f.data->>'pasta', 'em', f.data->>'em', 'olhar', f.data->'olhar',
        'usos', (select count(*) from public.posts p where p.cliente_id = d.cliente_id and p.data->'material'->'fotos' @> jsonb_build_array(jsonb_build_object('id', f.data->>'assetId'))))
        order by f.data->>'em' desc nulls last, f.id) from public._banco_de_fotos(d.cliente_id) f), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.data->>'titulo', 'data', p.data->>'data', 'formato', p.data->>'formato', 'canal', p.data->>'canal',
        'tema', p.data->'etapas'->'tema'->>'texto', 'roteiro', p.data->'etapas'->'roteiro'->>'texto', 'direcao', p.data->'etapas'->'direcao'->>'texto') order by p.data->>'data' nulls last)
        from public.posts p where p.cliente_id = d.cliente_id and d.entrada->'posts' ? p.id and public._faltam_fotos(p.data)), '[]'::jsonb));
end $$;

create or replace function public.especialista_fotos_vistas(p_chave text, p_demanda uuid, p_vistas jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare d public.demandas; n int;
begin
  perform public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.status <> 'em_producao' or d.tipo <> 'escolher_fotos' then raise exception 'demanda nao esta em producao'; end if;
  if jsonb_typeof(p_vistas) is distinct from 'array' or jsonb_array_length(p_vistas) > 60 then raise exception 'descricoes invalidas'; end if;
  update public.arquivos a set data = a.data || jsonb_build_object('olhar', jsonb_build_object('desc', left(v->>'desc', 400),
      'qualidade', case when v->>'qualidade' in ('boa', 'regular', 'ruim') then v->>'qualidade' else 'regular' end, 'em', now())), atualizado_em = now()
    from jsonb_array_elements(p_vistas) v where a.id = v->>'id' and a.cliente_id = d.cliente_id and coalesce(trim(v->>'desc'), '') <> '';
  get diagnostics n = row_count;
  return n;
end $$;

-- p_escolhas: [{ post, fotos: [id do arquivo em Arquivos], motivo }] ou [{ post, falta }]. Post que a equipe resolveu no meio do caminho fica como está.
create or replace function public.especialista_entregar_fotos(p_chave text, p_demanda uuid, p_escolhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.demandas; e jsonb; p public.posts; fotos jsonb; com int := 0; sem int := 0; quando text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  perform public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.status <> 'em_producao' or d.tipo <> 'escolher_fotos' then raise exception 'demanda nao esta em producao'; end if;
  if jsonb_typeof(p_escolhas) is distinct from 'array' or pg_column_size(p_escolhas) > 200000 then raise exception 'escolhas invalidas'; end if;
  -- Fechada antes de mexer nos posts: a passagem automática da arte confere o que está em andamento.
  update public.demandas set status = 'entregue', entregue_em = now(), retorno_em = now(), erro = null, atualizado_em = now() where id = d.id;
  for e in select * from jsonb_array_elements(p_escolhas) loop
    continue when not coalesce(d.entrada->'posts' ? (e->>'post'), false);
    select * into p from public.posts where id = e->>'post' and cliente_id = d.cliente_id for update;
    continue when p.id is null or not public._post_espera_fotos(p.id, p.data);
    select jsonb_agg(jsonb_build_object('id', f.data->>'assetId', 'nome', f.data->>'nome', 'tipo', f.data->>'tipo', 'banco', true) order by x.n) into fotos
      from (select v, min(n) n from jsonb_array_elements_text(case when jsonb_typeof(e->'fotos') = 'array' then e->'fotos' else '[]'::jsonb end) with ordinality t(v, n) group by v order by 2 limit 12) x
      join public._banco_de_fotos(d.cliente_id) f on f.id = x.v;
    if fotos is null then
      sem := sem + 1;
      update public.posts set data = data || jsonb_build_object('escolha', jsonb_build_object('em', quando, 'falta', left(coalesce(nullif(trim(e->>'falta'), ''), 'Nenhuma foto do banco combina com este post.'), 500))), atualizado_em = now() where id = p.id;
    else
      com := com + 1;
      update public.posts set data = (data - 'escolha') || jsonb_build_object('material', jsonb_build_object('fotos', fotos, 'em', quando, 'agente', left(coalesce(e->>'motivo', ''), 500))), atualizado_em = now() where id = p.id;
    end if;
  end loop;
  update public.demandas set resultado = jsonb_build_object('com_fotos', com, 'sem_fotos', sem, 'resumo', format('%s com fotos escolhidas, %s sem foto que combine.', com, sem)) where id = d.id;
  return jsonb_build_object('com_fotos', com, 'sem_fotos', sem);
end $$;

revoke all on function public._banco_de_fotos(text), public._faltam_fotos(jsonb), public._post_espera_fotos(text, jsonb), public._pedir_fotos(text, text[], boolean), public._diretor_passa_fotos() from public, anon, authenticated;
revoke all on function public.pedir_fotos(text, text) from public, anon;
grant execute on function public.pedir_fotos(text, text) to authenticated;
revoke all on function public.especialista_fotos(text, uuid), public.especialista_fotos_vistas(text, uuid, jsonb), public.especialista_entregar_fotos(text, uuid, jsonb) from public;
grant execute on function public.especialista_fotos(text, uuid), public.especialista_fotos_vistas(text, uuid, jsonb), public.especialista_entregar_fotos(text, uuid, jsonb) to anon, authenticated;
