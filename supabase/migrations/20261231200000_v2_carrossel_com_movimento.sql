-- Carrossel com movimento: cada tela pode ter, além da imagem, um vídeo curto com som (campo "video" do item de mídia do post).
-- 1. O Mac pode enviar também o vídeo de cada tela (esp-<código>-<n>.mp4), com a mesma autorização da arte.
-- 2. O retrato do que vai para as redes passa a contar o vídeo. Para post sem vídeo, o retrato não muda.
-- 3. publicacao_pedir: o Instagram recebe o vídeo da tela; o Facebook, que só aceita imagens em carrossel, recebe a imagem.
-- Não apaga nem altera nenhum dado. Aplicar antes do instalar.sh e do site.

create or replace function public._envio_esp_ok(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m text[];
begin
  m := regexp_match(coalesce(p_nome, ''), '^esp-([0-9a-f]{64})-([0-9]{1,2})\.(png|mp4)$');
  if m is null then return false; end if;
  return exists (
      select 1 from public.especialistas_envios e join public.demandas d on d.id = e.demanda_id
       where e.token = m[1] and e.expira_em > now() and d.status = 'em_producao')
    and (select count(*) from storage.objects o where o.bucket_id = 'midias' and o.name like 'esp-' || m[1] || '-%') < 24;
end $$;

create or replace function public._post_assinatura(d jsonb)
returns text language sql immutable set search_path = public as $$
  select md5(coalesce(d->'etapas'->'legenda'->>'texto', '') || '|' ||
             coalesce((select string_agg((x->>'id') || coalesce('+' || (x->>'video'), ''), ',' order by n) from jsonb_array_elements(d->'etapas'->'midia'->'itens') with ordinality t(x, n)), '') || '|' ||
             coalesce(d->'etapas'->'midia'->>'capaId', '') || '|' || coalesce(d->>'canal', '') || '|' || coalesce(d->>'formato', ''));
$$;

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
    if not (exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = x->>'id')
            or (x->>'tipo' like 'video/%' and exists (select 1 from public.arquivos a where a.cliente_id = p.cliente_id and 'r2-' || (a.data->>'videoId') = x->>'id'))) then raise exception 'arquivo de mídia não encontrado'; end if;
    -- Tela de carrossel com movimento: a imagem é a mídia, e o vídeo dela (o mesmo que foi aprovado no post) vai só para o Instagram.
    if x ? 'video' then
      if x->>'tipo' <> 'image/jpeg' or n < 2 or not exists (select 1 from jsonb_array_elements(p.data->'etapas'->'midia'->'itens') i where i->>'video' = x->>'video')
         or not exists (select 1 from storage.objects o where o.bucket_id = 'midias' and o.name = x->>'video') then raise exception 'vídeo da tela não encontrado; abra o post de novo'; end if;
    end if;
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
    values (g, p.cliente_id, p.id, c.id, c.rede, coalesce('@' || c.usuario, c.nome), fmt, leg,
            (select jsonb_agg(case when c.rede = 'instagram' and m ? 'video' then jsonb_build_object('id', m->>'video', 'tipo', 'video/mp4') else m - 'video' end order by k) from jsonb_array_elements(p_midias) with ordinality t(m, k)),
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
