-- Edição automática de Reels no Mac (pedido do Pedro, dezembro de 2026).
-- A equipe envia as gravações dentro do post e clica em "Editar vídeo". O Editor de vídeo, no Mac, corta, legenda e monta; o vídeo pronto entra na
-- mídia do post "Em aprovação". Antes de pedir, a equipe escolhe como quer cada vídeo (modelo, ritmo, legenda, peças, som). A capa é pedida sozinha, como já acontece com qualquer vídeo de Reels. Nada é publicado aqui.
-- Nenhuma tabela nova e nenhum post existente muda. Ordem: esta migração, depois o Mac (verificador 1.19.0), depois o site.
-- Para desfazer: drop function editar_reels, _videos_brutos, _imagens_do_post, _arquivo_do_pedido, _edicoes_do_post, especialista_seguir, envio_de_video_ok, especialista_entregar_reels;
-- recriar especialista_falhar (20261211013609) e especialista_autorizar_envio (20261211044318).

update public.agentes set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"editar_reels": "aprovar"}'::jsonb where id = 'editor_video';

-- Gravações enviadas neste post, na ordem de envio.
create or replace function public._videos_brutos(p_post text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(v order by em, id), '[]'::jsonb) from (
    select a.id, a.data->>'em' em, jsonb_build_object(
        'id', coalesce(nullif(a.data->>'videoId', ''), a.data->>'assetId'),
        'onde', case when coalesce(a.data->>'videoId', '') <> '' then 'r2' else 'midias' end,
        'nome', left(coalesce(a.data->>'nome', 'video'), 200)) v
      from public.arquivos a
     where a.data->>'postId' = p_post
       and (coalesce(a.data->>'videoId', '') <> '' or (coalesce(a.data->>'assetId', '') <> '' and a.data->>'tipo' like 'video/%'))) x;
$$;

-- Fotos e prints do material do post, na ordem de envio.
create or replace function public._imagens_do_post(p_post text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(v order by em, id), '[]'::jsonb) from (
    select a.id, a.data->>'em' em, jsonb_build_object('id', a.data->>'assetId', 'onde', 'midias', 'nome', left(coalesce(a.data->>'nome', 'imagem'), 200)) v
      from public.arquivos a
     where a.data->>'postId' = p_post and coalesce(a.data->>'assetId', '') <> '' and a.data->>'tipo' like 'image/%' order by 2, 1 limit 12) x;
$$;

-- Um arquivo de Arquivos usado no pedido (referência ou música): do mesmo cliente e do tipo certo.
create or replace function public._arquivo_do_pedido(p_id text, p_cliente text, p_tipo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', coalesce(nullif(a.data->>'videoId', ''), a.data->>'assetId'), 'onde', case when coalesce(a.data->>'videoId', '') <> '' then 'r2' else 'midias' end,
      'nome', left(coalesce(a.data->>'nome', 'arquivo'), 200))
    from public.arquivos a where a.id = p_id and a.data->>'clienteId' = p_cliente and a.data->>'tipo' like p_tipo || '/%'
     and coalesce(nullif(a.data->>'videoId', ''), a.data->>'assetId', '') <> '';
$$;

-- Mídias deste post que saíram da edição automática (só elas podem ser trocadas por uma versão nova).
create or replace function public._edicoes_do_post(p_post text)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.id) filter (where x.id is not null), '{}')
    from public.demandas d cross join lateral (select d.resultado->'video'->>'id' id union all
      select o->'video'->>'id' from jsonb_array_elements(case when jsonb_typeof(d.resultado->'outras') = 'array' then d.resultado->'outras' else '[]'::jsonb end) o) x where d.tipo = 'editar_reels' and d.status = 'entregue' and d.entrada->>'post_id' = p_post;
$$;

-- A equipe pede a edição com as escolhas dela, um ajuste na última versão, ou o vídeo inteiro depois de ver a amostra.
-- O pedido é montado aqui, com o que está salvo no post. As escolhas são conferidas uma a uma no Mac; aqui valem só a forma e os arquivos.
create or replace function public.editar_reels(p_post text, p_ajuste text default null, p_opcoes jsonb default null, p_continuar boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.posts; e jsonb; videos jsonb; feitas text[]; anterior public.demandas; novo uuid; ajuste text := left(trim(coalesce(p_ajuste, '')), 4000);
  op jsonb := coalesce(p_opcoes, '{}'::jsonb); extra jsonb := '{}'::jsonb; x jsonb; modelo public.demandas; imagens jsonb;
begin
  if not public.is_team() or not public.acesso('clientes', true) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into p from public.posts where id = p_post for update;
  if p.id is null then raise exception 'post não encontrado'; end if;
  e := p.data->'etapas';
  if p.data->>'formato' is distinct from 'Reels' or p.data->>'canal' = 'Stories' then raise exception 'a edição automática é só para Reels do feed'; end if;
  if coalesce(p.data->>'publicacao', '') in ('Publicado', 'Programação automática') then raise exception 'este post já foi publicado ou programado'; end if;
  if e->'roteiro'->>'status' is distinct from 'Aprovado' or e->'direcao'->>'status' is distinct from 'Aprovado' then raise exception 'aprove o roteiro e a direção antes de editar o vídeo'; end if;
  if public._post_em_andamento(p.id, array['editar_reels']) then raise exception 'este vídeo já está sendo editado'; end if;
  videos := public._videos_brutos(p.id);
  if jsonb_array_length(videos) = 0 then raise exception 'envie as gravações neste post antes de pedir a edição'; end if;
  if jsonb_array_length(videos) > 12 then raise exception 'deixe até 12 gravações neste post'; end if;
  feitas := public._edicoes_do_post(p.id);
  if exists (select 1 from jsonb_array_elements(coalesce(e->'midia'->'itens', '[]'::jsonb)) m where not (m->>'id' = any(feitas))) then
    raise exception 'este post já tem um arquivo pronto que não saiu da edição automática; tire esse arquivo antes'; end if;
  if jsonb_typeof(op) is distinct from 'object' or pg_column_size(op) > 20000 then raise exception 'escolhas inválidas'; end if;
  imagens := public._imagens_do_post(p.id);
  if ajuste <> '' or p_continuar then
    select * into anterior from public.demandas where tipo = 'editar_reels' and status = 'entregue' and entrada->>'post_id' = p.id order by entregue_em desc limit 1;
    if anterior.id is null then raise exception 'ainda não há uma versão para ajustar'; end if;
    if p_continuar and coalesce((anterior.resultado->>'amostra')::boolean, false) is not true then raise exception 'não há amostra esperando resposta'; end if;
    -- O ajuste mantém tudo o que foi escolhido no vídeo que está sendo ajustado.
    op := coalesce(anterior.entrada->'opcoes', '{}'::jsonb);
    extra := jsonb_strip_nulls(jsonb_build_object('referencia', anterior.entrada->'referencia', 'musica', anterior.entrada->'musica', 'modelo_aprovado', anterior.entrada->'modelo_aprovado'));
  else
    if op->>'modelo' = 'referencia' then
      x := public._arquivo_do_pedido(op->>'referencia', p.cliente_id, 'video');
      if x is null then raise exception 'escolha o vídeo de referência'; end if;
      extra := extra || jsonb_build_object('referencia', x);
    end if;
    if op->>'musica' = 'arquivo' then
      x := public._arquivo_do_pedido(op->>'musica_arquivo', p.cliente_id, 'audio');
      if x is null then raise exception 'escolha o arquivo da música'; end if;
      extra := extra || jsonb_build_object('musica', x);
    end if;
    if op->>'modelo' = 'aprovado' then
      select d.* into modelo from public.demandas d where d.tipo = 'editar_reels' and d.status = 'entregue' and d.id::text = op->>'aprovado' and d.cliente_id = p.cliente_id;
      if modelo.id is null then raise exception 'escolha qual vídeo aprovado serve de modelo'; end if;
      extra := extra || jsonb_build_object('modelo_aprovado', coalesce(modelo.resultado->'decisoes', '{}'::jsonb));
    end if;
  end if;
  insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, criado_por)
  values ('editor_video', p.cliente_id, 'editar_reels', left(case when ajuste = '' then 'Edição: ' else 'Ajuste no vídeo: ' end || coalesce(nullif(p.data->>'titulo', ''), 'Reels'), 200),
    'Editar as gravações deste post e entregar o Reels pronto para aprovação.',
    jsonb_build_object('post_id', p.id, 'etapas', '["midia"]'::jsonb, 'videos', videos, 'post', jsonb_build_object('titulo', p.data->>'titulo', 'data', p.data->>'data',
        'tema', e->'tema'->>'texto', 'roteiro', e->'roteiro'->>'texto', 'direcao', e->'direcao'->>'texto', 'edicao', e->'direcao'->>'edicao', 'legenda', e->'legenda'->>'texto'))
      || extra || jsonb_build_object('opcoes', op, 'imagens', imagens) || case when p_continuar then jsonb_build_object('continuar', true) else '{}'::jsonb end
      || case when ajuste = '' and not p_continuar then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object('ajuste_pedido', nullif(ajuste, ''))) || jsonb_build_object('demanda_anterior', anterior.id, 'decisoes_anteriores', coalesce(anterior.resultado->'decisoes', '{}'::jsonb)) end,
    auth.uid())
  returning id into novo;
  return novo;
end $$;

-- "definitivo" = não adianta tentar de novo (ex.: gravação sem som). O resto continua igual.
create or replace function public.especialista_falhar(p_chave text, p_demanda uuid, p_motivo text, p_erro text default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas;
begin
  k := public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.status <> 'em_producao' then raise exception 'demanda nao esta em producao'; end if;
  update public.demandas set
    status = case when p_motivo = 'cota' then 'aguardando_cota' when p_motivo = 'definitivo' or d.tentativas >= 3 then 'erro' else 'na_fila' end,
    tentativas = case when p_motivo = 'cota' then greatest(d.tentativas - 1, 0) else d.tentativas end,
    erro = left(coalesce(p_erro, case when p_motivo = 'cota' then 'Cota da assinatura atingida.' else 'Erro sem detalhe.' end), 2000),
    atualizado_em = now()
  where id = d.id;
end $$;

-- Trabalho longo: o Mac avisa que continua nele (não volta para a fila aos 45 minutos) e fica sabendo se a equipe cancelou.
create or replace function public.especialista_seguir(p_chave text, p_demanda uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public._especialista_chave(p_chave);
  update public.demandas set pego_em = now() where id = p_demanda and status = 'em_producao';
  return found;
end $$;

-- A autorização de envio passa a valer também para o vídeo da edição.
create or replace function public.especialista_autorizar_envio(p_chave text, p_demanda uuid) returns text
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; t text;
begin
  k := public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda;
  if d.id is null or d.status <> 'em_producao' or not (d.agente_id = 'designer' or d.tipo = 'editar_reels') then
    raise exception 'envio nao autorizado';
  end if;
  if (select count(*) from public.especialistas_envios where demanda_id = d.id) >= (case when d.tipo = 'editar_reels' then 8 else 3 end) then
    raise exception 'limite de envios deste pedido';
  end if;
  t := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.especialistas_envios(token, demanda_id) values (t, d.id);
  return t;
end $$;

-- O espaço de vídeos pergunta se o código vale: só para uma edição em produção, por 30 minutos.
create or replace function public.envio_de_video_ok(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.especialistas_envios e join public.demandas d on d.id = e.demanda_id
    where e.token = p_token and e.expira_em > now() and d.status = 'em_producao' and d.tipo = 'editar_reels');
$$;

-- O Mac entrega o vídeo pronto. Ele fica em Arquivos e entra na mídia do post, "Em aprovação". Devolve 'ok', ou 'fora' se o post mudou no meio
-- (publicado, ou a equipe pôs outro arquivo): aí o vídeo fica só em Arquivos. A amostra nunca entra na mídia, e as outras aberturas ficam em Arquivos.
create or replace function public.especialista_entregar_reels(p_chave text, p_demanda uuid, p_video jsonb, p_resultado jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare d public.demandas; p public.posts; feitas text[]; m jsonb; et jsonb; item jsonb; vid text := p_video->>'id'; nome text := left(coalesce(nullif(p_video->>'nome', ''), 'Reels.mp4'), 200); cabe boolean;
  amostra boolean := coalesce((p_resultado->>'amostra')::boolean, false); o jsonb;
begin
  perform public._especialista_chave(p_chave);
  if coalesce(vid, '') !~ '^[a-f0-9]{40}\.mp4$' then raise exception 'video invalido'; end if;
  if jsonb_typeof(p_resultado) is distinct from 'object' or pg_column_size(p_resultado) > 300000 then raise exception 'resultado invalido'; end if;
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.status <> 'em_producao' or d.tipo <> 'editar_reels' then raise exception 'demanda nao esta em producao'; end if;
  select * into p from public.posts where id = d.entrada->>'post_id' for update;

  insert into public.arquivos (id, data) values ('video-' || vid, jsonb_build_object('clienteId', d.cliente_id, 'postId', null, 'nome', nome, 'tipo', 'video/mp4',
    'tamanho', coalesce((p_video->>'tamanho')::bigint, 0), 'pasta', 'Usados', 'videoId', vid, 'url', '/api/videos/' || vid, 'em', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
  on conflict (id) do nothing;
  if jsonb_typeof(p_resultado->'outras') = 'array' then
    if jsonb_array_length(p_resultado->'outras') > 3 then raise exception 'resultado invalido'; end if;
    for o in select * from jsonb_array_elements(p_resultado->'outras') loop
      if coalesce(o->'video'->>'id', '') !~ '^r2-[a-f0-9]{40}\.mp4$' then raise exception 'video invalido'; end if;
      insert into public.arquivos (id, data) values ('video-' || substr(o->'video'->>'id', 4), jsonb_build_object('clienteId', d.cliente_id, 'postId', null, 'nome', left(coalesce(o->'video'->>'nome', nome), 200), 'tipo', 'video/mp4',
        'tamanho', coalesce((o->'video'->>'tamanho')::bigint, 0), 'pasta', 'Usados', 'videoId', substr(o->'video'->>'id', 4), 'url', '/api/videos/' || substr(o->'video'->>'id', 4), 'em', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
      on conflict (id) do nothing;
    end loop;
  end if;

  feitas := public._edicoes_do_post(d.entrada->>'post_id');
  m := p.data->'etapas'->'midia';
  cabe := p.id is not null and coalesce(p.data->>'publicacao', '') not in ('Publicado', 'Programação automática')
    and not exists (select 1 from jsonb_array_elements(coalesce(m->'itens', '[]'::jsonb)) x where not (x->>'id' = any(feitas)));
  item := jsonb_build_object('id', 'r2-' || vid, 'nome', nome, 'tipo', 'video/mp4');
  update public.demandas set status = case when cabe then 'entregue' else 'cancelada' end, entregue_em = now(), erro = null, atualizado_em = now(),
    resultado = p_resultado || jsonb_build_object('video', item) where id = d.id;
  if not cabe then return 'fora'; end if;
  if amostra then return 'ok'; end if;

  -- A capa era do vídeo antigo: sai com ele, e a nova é pedida pelo gatilho de sempre.
  et := jsonb_set(p.data->'etapas', '{midia}', (m - 'capa' - 'capaId') || jsonb_build_object('itens', jsonb_build_array(item), 'status', 'Em aprovação'));
  update public.posts set atualizado_em = now(), data = p.data || jsonb_build_object('etapas', et, 'status',
    case when coalesce(p.data->>'status', 'Rascunho') = 'Rascunho' then 'Rascunho'
         when exists (select 1 from unnest(array['tema','roteiro','direcao','legenda']) k where et->k->>'status' = 'Ajuste') then 'Ajuste' else 'Em aprovação' end)
   where id = p.id;
  return 'ok';
end $$;

revoke all on function public._videos_brutos(text), public._edicoes_do_post(text), public._imagens_do_post(text), public._arquivo_do_pedido(text, text, text) from public, anon, authenticated;
revoke all on function public.editar_reels(text, text, jsonb, boolean) from public, anon;
grant execute on function public.editar_reels(text, text, jsonb, boolean) to authenticated;
revoke all on function public.especialista_seguir(text, uuid), public.envio_de_video_ok(text), public.especialista_entregar_reels(text, uuid, jsonb, jsonb) from public;
grant execute on function public.especialista_seguir(text, uuid), public.envio_de_video_ok(text), public.especialista_entregar_reels(text, uuid, jsonb, jsonb) to anon, authenticated;
