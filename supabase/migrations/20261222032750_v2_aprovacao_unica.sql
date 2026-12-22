-- Uma aprovação só (pedido do Pedro em 22/12/2026): vale a da equipe ou a do cliente, a que vier primeiro, e atualiza para os dois.
-- Sai a trava do ok do cliente na publicação, a liberação sem o cliente e a escolha por cliente (20261222031148).
-- O cliente passa a ver no portal os posts completos que a equipe mandou para aprovação, e a aprovação dele aprova o próprio post.
-- Entrega de agente que ainda não foi para o post continua só com a equipe.
-- Para desfazer: recriar portal_dados, portal_responder, publicacao_pedir, _cliente_versao, _cliente_aprovou e cliente_liberar de 20261222031148.

-- A versão que o cliente viu: tudo o que aparece para ele, textos inclusive.
create or replace function public._post_versao(d jsonb)
returns text language sql immutable set search_path = public as $$
  select md5(coalesce(d->'etapas'->'tema'->>'texto', '') || '|' || coalesce(d->'etapas'->'roteiro'->>'texto', '') || '|' ||
             coalesce(d->'etapas'->'direcao'->>'texto', '') || '|' || public._post_assinatura(d));
$$;

-- O cliente pode decidir: post completo, com mídia, sem etapa em rascunho ou ajuste e sem versão nova de agente esperando a equipe.
create or replace function public._cliente_ve(p_post text, d jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select bool_and(coalesce(d->'etapas'->k->>'status', '') in ('Aprovado', 'Em aprovação')) from unnest(array['tema','roteiro','direcao','midia','legenda']) k), false)
     and coalesce(jsonb_array_length(d->'etapas'->'midia'->'itens'), 0) > 0
     and not exists (select 1 from public.aprovacoes a where a.status = 'pendente' and a.conteudo->>'post_id' = p_post);
$$;

create or replace function public._cliente_versao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public._post_versao(new.data) is distinct from public._post_versao(old.data) then
    update public.post_cliente set status = 'vencida' where post_id = new.id and status = 'aprovado' and assinatura <> public._post_versao(new.data);
  end if;
  return new;
end $$;

-- Portal
create or replace function public.portal_dados(p_token uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare cid text; c jsonb;
begin
  select cliente_id into cid from public.portal_acessos where token = p_token and ativo;
  if cid is null then return null; end if;
  select data into c from public.clientes where id = cid;
  if c is null or coalesce((c->>'excluido')::boolean,false) then return null; end if;
  return jsonb_build_object(
    'cliente', jsonb_build_object('id', cid, 'nome', c->>'nome', 'segmento', c->>'segmento', 'handle', c->>'handle', 'fotoId', c->>'fotoId', 'cor', c->>'cor'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.data->>'titulo', 'data', p.data->>'data', 'hora', p.data->>'hora', 'mes', p.data->>'mes',
        'formato', p.data->>'formato', 'canal', coalesce(p.data->>'canal','Feed'),
        'status', case when p.saiu or p.pronto then 'Aprovado' when p.decide then 'Em aprovação' else 'Ajuste' end,
        'versao', public._post_versao(p.data), 'veiculacao', p.data->>'publicacao', 'etapas', case when p.pronto or p.saiu or p.decide then p.data->'etapas' end,
        'conversa', coalesce((select jsonb_agg(jsonb_build_object('texto', m.data->>'texto', 'lado', m.data->>'lado', 'em', m.data->>'em') order by m.data->>'em')
                   from public.post_conversa m where m.post_id = p.id), '[]'::jsonb)))
      from (select x.id, x.data, public._post_aprovado(x.data) pronto, coalesce(x.data->>'publicacao','') = 'Publicado' saiu,
                   public._cliente_ve(x.id, x.data) and not exists (select 1 from public.post_cliente r where r.post_id = x.id and r.status = 'ajuste' and r.assinatura = public._post_versao(x.data)) decide
              from public.posts x where x.cliente_id = cid) p
      where p.pronto or p.saiu or p.decide or exists (select 1 from public.post_cliente r where r.post_id = p.id)), '[]'::jsonb),
    'ideias', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.data->>'tipo', 'titulo', i.data->>'titulo', 'texto', i.data->>'texto', 'url', i.data->>'url', 'arquivos', i.data->'arquivos', 'em', i.data->>'em'))
      from public.criativo i where i.cliente_id = cid and coalesce((i.data->>'portal')::boolean,false)), '[]'::jsonb),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.data->>'nome', 'assetId', a.data->>'assetId', 'url', a.data->>'url', 'tipo', a.data->>'tipo', 'tamanho', a.data->'tamanho', 'em', a.data->>'em', 'pasta', a.data->>'pasta'))
      from public.arquivos a where a.cliente_id = cid and coalesce((a.data->>'portal')::boolean,false)), '[]'::jsonb)
  );
end $function$;

create or replace function public.portal_responder(p_token uuid, p_post_id text, p_acao text, p_nota text, p_versao text default null, p_etapas text[] default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text; p record; et jsonb; k text; ks text[]; pronto boolean; saiu boolean; decide boolean; ver text; nota text := nullif(left(btrim(coalesce(p_nota, '')), 4000), '');
  agora text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select cliente_id into cid from public.portal_acessos where token = p_token and ativo;
  if cid is null then raise exception 'acesso invalido'; end if;
  if p_acao is null or p_acao not in ('aprovar', 'ajuste', 'comentar') then raise exception 'acao invalida'; end if;
  select id, data into p from public.posts where id = p_post_id and cliente_id = cid for update;
  if p.id is null then raise exception 'conteudo nao encontrado'; end if;
  pronto := public._post_aprovado(p.data); saiu := coalesce(p.data->>'publicacao','') = 'Publicado'; ver := public._post_versao(p.data);
  decide := public._cliente_ve(p.id, p.data) and not exists (select 1 from public.post_cliente where post_id = p.id and status = 'ajuste' and assinatura = ver);
  if not pronto and not saiu and not decide and not exists (select 1 from public.post_cliente where post_id = p.id) then raise exception 'conteudo nao encontrado'; end if;

  if p_acao = 'comentar' then
    if nota is null then raise exception 'escreva o comentário'; end if;
  else
    if saiu then raise exception 'este conteúdo já foi publicado'; end if;
    if pronto then raise exception 'este conteúdo já está aprovado; se precisar mudar algo, fale com a equipe'; end if;
    if not decide then raise exception 'a equipe está ajustando este conteúdo; a nova versão aparece aqui quando ficar pronta'; end if;
    if p_versao is distinct from ver then raise exception 'este conteúdo mudou enquanto você olhava; atualize a página para ver a versão nova'; end if;
  end if;

  if p_acao = 'aprovar' then
    insert into public.post_cliente as r (post_id, cliente_id, status, assinatura, etapas, nota, em) values (p.id, cid, 'aprovado', ver, null, nota, now())
      on conflict (post_id) do update set status = 'aprovado', assinatura = excluded.assinatura, etapas = null, nota = excluded.nota, por = null, em = now();
    -- É a mesma aprovação da equipe: o post fica aprovado para os dois.
    et := p.data->'etapas';
    foreach k in array array['tema','roteiro','direcao','midia','legenda'] loop et := jsonb_set(et, array[k,'status'], '"Aprovado"', true); end loop;
    update public.posts set data = data || jsonb_build_object('etapas', et, 'status', 'Aprovado', 'atualizadoEm', agora), atualizado_em = now() where id = p.id;
  elsif p_acao = 'ajuste' then
    if nota is null then raise exception 'conte o que precisa mudar'; end if;
    select array_agg(e) into ks from unnest(array['tema','roteiro','direcao','midia','legenda']) e where e = any(p_etapas);
    ks := coalesce(ks, array['midia','legenda']);
    et := p.data->'etapas';
    foreach k in array ks loop et := jsonb_set(et, array[k,'status'], '"Em aprovação"', true); end loop;
    insert into public.post_cliente as r (post_id, cliente_id, status, assinatura, etapas, nota, em) values (p.id, cid, 'ajuste', ver, ks, nota, now())
      on conflict (post_id) do update set status = 'ajuste', assinatura = excluded.assinatura, etapas = excluded.etapas, nota = excluded.nota, por = null, em = now();
    -- status 'Ajuste' aciona a automação de ajuste do portal, que só sabe refazer textos.
    update public.posts set data = data || jsonb_build_object('etapas', et, 'status', case when ks = array['midia'] then 'Em aprovação' else 'Ajuste' end, 'atualizadoEm', agora), atualizado_em = now() where id = p.id;
  end if;

  insert into public.post_conversa(id, post_id, data) values (replace(gen_random_uuid()::text,'-',''), p.id,
    jsonb_build_object('texto', coalesce(nota, 'Aprovado pelo cliente.'), 'lado','cliente','por',null,'em', agora));
  insert into public.atividades(id, data) values (replace(gen_random_uuid()::text,'-',''), jsonb_build_object('oppId', null, 'clienteId', cid,
    'nome', (select data->>'nome' from public.clientes where id = cid), 'tipo','portal',
    'texto', case p_acao when 'aprovar' then 'cliente aprovou um conteúdo pelo portal' when 'ajuste' then 'cliente pediu ajuste pelo portal' else 'cliente comentou no portal' end,
    'por', null, 'em', agora));
  return jsonb_build_object('ok', true);
end $$;

-- Publicar: volta a versão sem a trava do cliente (20261221223413). As 5 etapas aprovadas continuam obrigatórias.
create or replace function public.publicacao_pedir(p_post text, p_conexoes uuid[], p_midias jsonb, p_capa text default null, p_quando timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  p record; c public.meta_conexoes; g uuid := gen_random_uuid(); dem uuid; x jsonb;
  leg text; fmt text; n int; videos int; contas jsonb := '[]'::jsonb;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select id, cliente_id, data into p from public.posts where id = p_post for update;
  if p.id is null then raise exception 'post não encontrado'; end if;
  if not public._post_aprovado(p.data) then raise exception 'aprove as 5 etapas do post antes de publicar'; end if;
  if coalesce(cardinality(p_conexoes), 0) = 0 then raise exception 'escolha pelo menos uma conta'; end if;
  if p_quando is not null and p_quando < now() - interval '5 minutes' then raise exception 'o horário escolhido já passou'; end if;
  if p_quando is not null and p_quando > now() + interval '180 days' then raise exception 'o horário escolhido está longe demais'; end if;

  if jsonb_typeof(p_midias) is distinct from 'array' then raise exception 'mídias inválidas'; end if;
  n := jsonb_array_length(p_midias);
  if n = 0 then raise exception 'o post não tem mídia'; end if;
  if n <> jsonb_array_length(coalesce(p.data->'etapas'->'midia'->'itens', '[]'::jsonb)) then raise exception 'as mídias não batem com as do post; abra o post de novo'; end if;
  if n > 10 then raise exception 'o limite é de 10 mídias por post'; end if;
  for x in select * from jsonb_array_elements(p_midias) loop
    if coalesce(x->>'tipo', '') not in ('image/jpeg', 'video/mp4', 'video/quicktime') then raise exception 'as redes só aceitam imagem JPEG e vídeo MP4 ou MOV'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = x->>'id') then raise exception 'arquivo de mídia não encontrado'; end if;
  end loop;
  if p_capa is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = p_capa) then raise exception 'capa não encontrada'; end if;
  select count(*) into videos from jsonb_array_elements(p_midias) m where m->>'tipo' like 'video/%';

  if p.data->>'canal' = 'Stories' then
    if n > 1 then raise exception 'por enquanto, cada story leva uma mídia só'; end if;
    fmt := 'story';
  elsif n > 1 then fmt := 'carrossel';
  elsif videos = 1 then fmt := 'reels';
  else fmt := 'imagem'; end if;

  leg := public._legenda_limpa(p.data->'etapas'->'legenda'->>'texto');
  if fmt <> 'story' and leg = '' then raise exception 'o post está sem legenda'; end if;

  for c in select * from public.meta_conexoes where id = any(p_conexoes) loop
    if c.cliente_id <> p.cliente_id then raise exception 'esta conta não é deste cliente'; end if;
    if c.status <> 'ativa' then raise exception 'a conta % precisa ser reconectada na aba Redes', coalesce(c.usuario, c.nome); end if;
    if c.rede = 'instagram' and length(leg) > 2200 then raise exception 'a legenda passa de 2.200 caracteres, o limite do Instagram'; end if;
    if c.rede = 'facebook' and fmt = 'story' then raise exception 'stories no Facebook ainda não estão disponíveis'; end if;
    if c.rede = 'facebook' and fmt = 'carrossel' and videos > 0 then raise exception 'no Facebook, o carrossel só pode ter imagens'; end if;
    if exists (select 1 from public.meta_envios e where e.post_id = p.id and e.conexao_id = c.id and e.status <> 'cancelado') then
      raise exception 'este post já tem uma publicação para %', coalesce('@' || c.usuario, c.nome); end if;
    contas := contas || jsonb_build_object('rede', c.rede, 'conta', coalesce('@' || c.usuario, c.nome));
    insert into public.meta_envios (grupo, cliente_id, post_id, conexao_id, rede, conta, formato, legenda, midias, capa_id, assinatura, quando)
    values (g, p.cliente_id, p.id, c.id, c.rede, coalesce('@' || c.usuario, c.nome), fmt, leg, p_midias,
            case when fmt = 'reels' then p_capa end, public._post_assinatura(p.data), p_quando);
  end loop;
  if jsonb_array_length(contas) <> (select count(distinct u) from unnest(p_conexoes) u) then raise exception 'conta não encontrada'; end if;

  insert into public.demandas (agente_id, cliente_id, tipo, titulo, instrucoes, entrada, prioridade, criado_por)
  values ('qa', p.cliente_id, 'revisar_publicacao', left('Publicar: ' || coalesce(nullif(p.data->>'titulo', ''), 'post'), 200),
          'Conferir a versão final deste post antes de ele ser publicado nas redes.',
          jsonb_build_object('post_id', p.id, 'publicacao', jsonb_build_object('grupo', g, 'contas', contas, 'formato', fmt,
            'legenda', case when fmt = 'story' then '' else leg end, 'midias', p_midias, 'capa_id', p_capa, 'quando', p_quando)),
          'normal', auth.uid())
  returning id into dem;
  update public.meta_envios set demanda_id = dem where grupo = g;
  update public.posts set data = data || '{"publicacao":"Programação automática"}'::jsonb, atualizado_em = now() where id = p.id;
  return g;
end $$;

drop function if exists public.cliente_liberar(text);
drop function if exists public._cliente_aprovou(text, jsonb);
revoke all on function public._post_versao(jsonb), public._cliente_ve(text, jsonb), public._cliente_versao() from public, anon, authenticated;
