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
        'formato', p.data->>'formato', 'canal', coalesce(p.data->>'canal','Feed'), 'status', p.data->>'status', 'veiculacao', p.data->>'publicacao', 'etapas', p.data->'etapas',
        'conversa', coalesce((select jsonb_agg(jsonb_build_object('texto', m.data->>'texto', 'lado', m.data->>'lado', 'em', m.data->>'em') order by m.data->>'em')
                   from public.post_conversa m where m.post_id = p.id), '[]'::jsonb)))
      from public.posts p where p.cliente_id = cid and p.status <> 'Rascunho'), '[]'::jsonb),
    'ideias', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.data->>'tipo', 'titulo', i.data->>'titulo', 'texto', i.data->>'texto', 'url', i.data->>'url', 'arquivos', i.data->'arquivos', 'em', i.data->>'em'))
      from public.criativo i where i.cliente_id = cid and coalesce((i.data->>'portal')::boolean,false)), '[]'::jsonb),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.data->>'nome', 'assetId', a.data->>'assetId', 'url', a.data->>'url', 'tipo', a.data->>'tipo', 'tamanho', a.data->'tamanho', 'em', a.data->>'em', 'pasta', a.data->>'pasta'))
      from public.arquivos a where a.cliente_id = cid and coalesce((a.data->>'portal')::boolean,false)), '[]'::jsonb)
  );
end $function$;
grant execute on function public.portal_dados(uuid) to anon, authenticated;
grant execute on function public.portal_responder(uuid, text, text, text) to anon, authenticated;
