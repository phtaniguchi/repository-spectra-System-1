-- Aprovação do cliente pelo portal, com escolha por cliente (22/12/2026).
-- Ordem: a equipe aprova as 5 etapas (sempre) → o cliente aprova no portal → "Publicar nas redes" libera.
-- Nem todo cliente entra para aprovar, então há duas saídas:
--   1. Em cada cliente, clientes.data.quemAprova = 'equipe' dispensa o ok dele (o padrão é 'cliente').
--   2. cliente_liberar(post): a equipe libera um post só, quando o cliente não responde. Fica registrado quem liberou.
-- A resposta fica numa tabela que a equipe só lê: as telas nunca registram um ok como se fosse do cliente.
-- O ok (do cliente ou da equipe) vale só para a versão vista: legenda, mídias, capa, canal e formato. Mudou, precisa de novo.
-- Também cria especialista_gravacoes: a lista de vídeos a gravar, para o Mac criar uma pasta por post.
-- Para desfazer: recriar portal_dados (20261210034457), portal_responder (base) e publicacao_pedir (20261221223413)
-- e remover o gatilho cliente_versao em posts, as funções _cliente_versao, _cliente_aprovou, cliente_liberar e
-- especialista_gravacoes e a tabela post_cliente.

create table if not exists public.post_cliente (
  post_id text primary key references public.posts(id) on delete cascade,
  cliente_id text not null references public.clientes(id) on delete cascade,
  status text not null check (status in ('aprovado', 'equipe', 'ajuste', 'vencida')),   -- equipe = liberado sem o cliente; vencida = tinha ok, mas o post mudou depois
  assinatura text not null,
  etapas text[],                -- o que o cliente quer mudar
  nota text,
  por uuid references public.profiles(id) on delete set null,   -- quem liberou, quando foi a equipe
  em timestamptz not null default now()
);
create index if not exists post_cliente_cliente_idx on public.post_cliente (cliente_id);
alter table public.post_cliente enable row level security;
revoke all on public.post_cliente from anon, authenticated;
grant select on public.post_cliente to authenticated;
drop policy if exists "equipe le resposta do cliente" on public.post_cliente;
create policy "equipe le resposta do cliente" on public.post_cliente for select to authenticated using (public.acesso('clientes'));
do $$ begin
  begin alter publication supabase_realtime add table public.post_cliente; exception when others then null; end;
end $$;

create or replace function public._cliente_aprovou(p_post text, d jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clientes c where c.id = d->>'clienteId' and c.data->>'quemAprova' = 'equipe')
      or exists (select 1 from public.post_cliente c where c.post_id = p_post and c.status in ('aprovado', 'equipe') and c.assinatura = public._post_assinatura(d));
$$;

-- A equipe libera um post sem esperar o cliente. As 5 etapas continuam obrigatórias.
create or replace function public.cliente_liberar(p_post text)
returns void language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.acesso('clientes', true) then raise exception 'sem_permissao'; end if;
  select id, cliente_id, data into p from public.posts where id = p_post for update;
  if p.id is null then raise exception 'post não encontrado'; end if;
  if not public._post_aprovado(p.data) then raise exception 'aprove as 5 etapas do post antes de liberar'; end if;
  if public._cliente_aprovou(p.id, p.data) then return; end if;
  insert into public.post_cliente as r (post_id, cliente_id, status, assinatura, etapas, nota, por, em)
    values (p.id, p.cliente_id, 'equipe', public._post_assinatura(p.data), null, null, auth.uid(), now())
    on conflict (post_id) do update set status = 'equipe', assinatura = excluded.assinatura, etapas = null, nota = null, por = excluded.por, em = now();
  insert into public.atividades(id, data) values (replace(gen_random_uuid()::text,'-',''), jsonb_build_object('oppId', null, 'clienteId', p.cliente_id,
    'nome', (select data->>'nome' from public.clientes where id = p.cliente_id), 'tipo', 'portal', 'texto', 'equipe liberou um conteúdo sem esperar o cliente',
    'por', auth.uid(), 'em', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
end $$;
revoke all on function public.cliente_liberar(text) from public, anon;
grant execute on function public.cliente_liberar(text) to authenticated;

-- O post mudou depois do ok do cliente: o ok deixa de valer.
create or replace function public._cliente_versao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public._post_assinatura(new.data) is distinct from public._post_assinatura(old.data) then
    update public.post_cliente set status = 'vencida' where post_id = new.id and status in ('aprovado', 'equipe') and assinatura <> public._post_assinatura(new.data);
  end if;
  return new;
end $$;
drop trigger if exists cliente_versao on public.posts;
create trigger cliente_versao after update of data on public.posts for each row execute function public._cliente_versao();

-- Portal: o cliente vê o que a equipe já aprovou. Enquanto um post está sendo refeito, ele vê só o título e a conversa.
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
        'status', case when p.saiu or (p.pronto and public._cliente_aprovou(p.id, p.data)) then 'Aprovado' when p.pronto then 'Em aprovação' else 'Ajuste' end,
        'versao', public._post_assinatura(p.data), 'veiculacao', p.data->>'publicacao', 'etapas', case when p.pronto or p.saiu then p.data->'etapas' end,
        'conversa', coalesce((select jsonb_agg(jsonb_build_object('texto', m.data->>'texto', 'lado', m.data->>'lado', 'em', m.data->>'em') order by m.data->>'em')
                   from public.post_conversa m where m.post_id = p.id), '[]'::jsonb)))
      from (select x.id, x.data, public._post_aprovado(x.data) pronto, coalesce(x.data->>'publicacao','') = 'Publicado' saiu
              from public.posts x where x.cliente_id = cid) p
      where p.pronto or p.saiu or exists (select 1 from public.post_cliente r where r.post_id = p.id)), '[]'::jsonb),
    'ideias', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.data->>'tipo', 'titulo', i.data->>'titulo', 'texto', i.data->>'texto', 'url', i.data->>'url', 'arquivos', i.data->'arquivos', 'em', i.data->>'em'))
      from public.criativo i where i.cliente_id = cid and coalesce((i.data->>'portal')::boolean,false)), '[]'::jsonb),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.data->>'nome', 'assetId', a.data->>'assetId', 'url', a.data->>'url', 'tipo', a.data->>'tipo', 'tamanho', a.data->'tamanho', 'em', a.data->>'em', 'pasta', a.data->>'pasta'))
      from public.arquivos a where a.cliente_id = cid and coalesce((a.data->>'portal')::boolean,false)), '[]'::jsonb)
  );
end $function$;

-- Resposta do cliente. "ajuste" devolve as etapas escolhidas para a aba Aprovações, com o recado dele.
drop function if exists public.portal_responder(uuid, text, text, text);
create or replace function public.portal_responder(p_token uuid, p_post_id text, p_acao text, p_nota text, p_versao text default null, p_etapas text[] default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text; p record; et jsonb; k text; ks text[]; pronto boolean; saiu boolean; ver text; nota text := nullif(left(btrim(coalesce(p_nota, '')), 4000), '');
  agora text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  select cliente_id into cid from public.portal_acessos where token = p_token and ativo;
  if cid is null then raise exception 'acesso invalido'; end if;
  if p_acao is null or p_acao not in ('aprovar', 'ajuste', 'comentar') then raise exception 'acao invalida'; end if;
  select id, data into p from public.posts where id = p_post_id and cliente_id = cid for update;
  if p.id is null then raise exception 'conteudo nao encontrado'; end if;
  pronto := public._post_aprovado(p.data); saiu := coalesce(p.data->>'publicacao','') = 'Publicado'; ver := public._post_assinatura(p.data);
  if not pronto and not saiu and not exists (select 1 from public.post_cliente where post_id = p.id) then raise exception 'conteudo nao encontrado'; end if;

  if p_acao = 'comentar' then
    if nota is null then raise exception 'escreva o comentário'; end if;
  else
    if saiu then raise exception 'este conteúdo já foi publicado'; end if;
    if not pronto then raise exception 'a equipe está ajustando este conteúdo; a nova versão aparece aqui quando ficar pronta'; end if;
    if p_versao is distinct from ver then raise exception 'este conteúdo mudou enquanto você olhava; atualize a página para ver a versão nova'; end if;
    if public._cliente_aprovou(p.id, p.data) then raise exception 'este conteúdo já está aprovado; se precisar mudar algo, fale com a equipe'; end if;
  end if;

  if p_acao = 'aprovar' then
    insert into public.post_cliente as r (post_id, cliente_id, status, assinatura, etapas, nota, em) values (p.id, cid, 'aprovado', ver, null, nota, now())
      on conflict (post_id) do update set status = 'aprovado', assinatura = excluded.assinatura, etapas = null, nota = excluded.nota, por = null, em = now();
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
revoke all on function public.portal_responder(uuid, text, text, text, text, text[]) from public;
grant execute on function public.portal_responder(uuid, text, text, text, text, text[]) to anon, authenticated;
revoke all on function public._cliente_aprovou(text, jsonb), public._cliente_versao() from public, anon, authenticated;

-- Publicar: igual à versão anterior, com uma trava a mais (o ok do cliente).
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
  if not public._cliente_aprovou(p.id, p.data) then raise exception 'falta o ok do cliente nesta versão; ele aprova no portal, ou a equipe libera pelo post'; end if;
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

-- Vídeos a gravar: Reels com roteiro aprovado e mídia em aberto. O Mac cria uma pasta para cada um, onde ficam os brutos.
create or replace function public.especialista_gravacoes(p_chave text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._especialista_chave(p_chave);
  return coalesce((select jsonb_agg(x.j) from (
    select jsonb_build_object('id', p.id, 'cliente', c.data->>'nome', 'titulo', p.data->>'titulo', 'data', p.data->>'data',
             'roteiro', p.data->'etapas'->'roteiro'->>'texto', 'direcao', p.data->'etapas'->'direcao'->>'texto', 'edicao', p.data->'etapas'->'direcao'->>'edicao') j
      from public.posts p join public.clientes c on c.id = p.cliente_id
     where p.data->>'formato' = 'Reels' and p.data->'etapas'->'roteiro'->>'status' = 'Aprovado'
       and coalesce(p.data->'etapas'->'midia'->>'status', '') <> 'Aprovado' and coalesce(p.data->>'publicacao', '') <> 'Publicado'
       and coalesce(p.data->>'data', '9999') >= to_char(now() - interval '60 days', 'YYYY-MM-DD')
       and not coalesce((c.data->>'excluido')::boolean, false)
     order by p.data->>'data' limit 200) x), '[]'::jsonb);
end $$;
revoke all on function public.especialista_gravacoes(text) from public;
grant execute on function public.especialista_gravacoes(text) to anon, authenticated;
