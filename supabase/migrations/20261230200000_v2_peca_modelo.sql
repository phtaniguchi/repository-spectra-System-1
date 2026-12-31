-- Peça aprovada vira modelo (ponto 3 da análise de referências).
-- A equipe marca um post aprovado (posts.data.modelo = { em, nota }), e os próximos do mesmo cliente e do mesmo tipo seguem o jeito dele.
-- O modelo vai junto quando o Mac pega o pedido, venha ele de onde vier: Diretor, passagem automática, automação ou calendário.
-- Nenhuma tabela nova e nenhum dado existente muda. O verificador antigo ignora o campo novo.
-- Para desfazer: recriar especialista_pegar de 20261222050000 e apagar _modelos_do_cliente.

-- Um modelo por tipo (Estático, Carrossel, Reels, Stories): o marcado por último, só com as cinco etapas aprovadas.
create or replace function public._modelos_do_cliente(p_cliente text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'tipo', m.tipo, 'titulo', m.data->>'titulo', 'nota', m.data->'modelo'->>'nota',
      'tema', m.data->'etapas'->'tema'->>'texto', 'roteiro', m.data->'etapas'->'roteiro'->>'texto',
      'direcao', m.data->'etapas'->'direcao'->>'texto', 'legenda', m.data->'etapas'->'legenda'->>'texto',
      -- No Reels, o visual que serve de modelo é a capa. A página que gerou cada arte está na entrega do Designer; arte enviada pela equipe vai só como imagem.
      'artes', coalesce((select jsonb_agg(jsonb_build_object('id', i.x->>'id', 'nome', i.x->>'nome', 'html',
            (select y->>'html' from public.aprovacoes a, jsonb_array_elements(a.conteudo->'artes') y
              where a.cliente_id = p_cliente and a.conteudo @> jsonb_build_object('artes', jsonb_build_array(jsonb_build_object('id', i.x->>'id')))
                and y->>'id' = i.x->>'id' limit 1)) order by i.n)
          from jsonb_array_elements(case
              when m.tipo = 'Reels' then case when m.data->'etapas'->'midia'->'capa'->>'id' is null then '[]'::jsonb
                else jsonb_build_array((m.data->'etapas'->'midia'->'capa') || '{"tipo": "image/png"}') end
              when jsonb_typeof(m.data->'etapas'->'midia'->'itens') = 'array' then m.data->'etapas'->'midia'->'itens' else '[]'::jsonb end) with ordinality i(x, n)
         where i.x->>'tipo' like 'image/%'), '[]'::jsonb)) order by m.tipo), '[]'::jsonb)
    from (select distinct on (t.tipo) t.* from (
            select p.id, p.data, case when p.data->>'canal' = 'Stories' then 'Stories' else p.data->>'formato' end tipo
              from public.posts p
             where p.cliente_id = p_cliente and jsonb_typeof(p.data->'modelo') = 'object' and public._post_aprovado(p.data)) t
           where t.tipo is not null
           order by t.tipo, t.data->'modelo'->>'em' desc) m;
$$;
revoke all on function public._modelos_do_cliente(text) from public, anon, authenticated;

-- Corpo igual ao anterior + a linha 'modelos'.
create or replace function public.especialista_pegar(p_chave text, p_agentes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; c jsonb;
begin
  k := public._especialista_chave(p_chave);

  update public.demandas set
    status = case when tentativas >= 3 then 'erro' else 'na_fila' end,
    erro = case when tentativas >= 3 then 'Parou no meio 3 vezes.' else erro end,
    atualizado_em = now()
  where status = 'em_producao' and pego_em < now() - interval '45 minutes';

  update public.demandas set status = 'na_fila', atualizado_em = now()
  where status = 'aguardando_cota' and atualizado_em < now() - interval '1 hour';

  select dm.* into d from public.demandas dm
    join public.agentes a on a.id = dm.agente_id and a.ativo
   where dm.status = 'na_fila' and dm.agente_id = any(p_agentes)
   order by case dm.prioridade when 'alta' then 0 when 'normal' then 1 else 2 end, dm.criado_em
   limit 1
   for update of dm skip locked;
  if d.id is null then return null; end if;

  update public.demandas set status = 'em_producao', tentativas = tentativas + 1, pego_por = k.nome,
    pego_em = now(), erro = null, atualizado_em = now()
  where id = d.id;

  if d.cliente_id is not null then
    select jsonb_build_object(
      'id', cl.id, 'nome', cl.data->>'nome', 'segmento', cl.data->>'segmento', 'handle', cl.data->>'handle',
      'tipo', cl.data->>'tipo', 'cidade', cl.data->>'cidade', 'whatsapp', cl.data->>'whatsapp',
      'servicos', cl.data->'servicos', 'redes', cl.data->'redes',
      'memoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', m.categoria, 'texto', m.texto) order by m.criado_em)
                  from public.marca_memoria m where m.cliente_id = cl.id and m.ativo), '[]'::jsonb),
      'briefing', (select b.data->>'respostas' from public.briefings b where b.cliente_id = cl.id limit 1),
      'briefing_perguntas', (select b.data->>'perguntas' from public.briefings b where b.cliente_id = cl.id limit 1),
      'briefing_diretrizes', (select b.data->>'diretrizes' from public.briefings b where b.cliente_id = cl.id limit 1),
      'posts', coalesce((select jsonb_agg(x order by x->>'data' nulls last) from (
          select jsonb_build_object('data', p.data->>'data', 'titulo', p.data->>'titulo', 'formato', p.data->>'formato',
                                    'canal', p.data->>'canal', 'status', p.data->>'status',
                                    'tema', p.data->'etapas'->'tema'->>'texto') x
            from public.posts p
           where p.cliente_id = cl.id
             and (p.data->>'data' is null or p.data->>'data' between to_char(current_date - 30, 'YYYY-MM-DD') and to_char(current_date + 90, 'YYYY-MM-DD'))
           order by p.data->>'data' nulls last
           limit 80) t), '[]'::jsonb),
      'datas_estrategicas', coalesce((select jsonb_agg(jsonb_build_object('data', de.data->>'data', 'nome', de.data->>'nome', 'ideia', de.data->>'ideia') order by de.data->>'data')
          from public.datas_estrategicas de
         where de.cliente_id = cl.id and de.data->>'data' >= to_char(current_date, 'YYYY-MM-DD')), '[]'::jsonb),
      'analise', (select a.data->>'documento' from public.analises a where a.cliente_id = cl.id
                   order by (a.data->>'versao')::int desc nulls last limit 1),
      'kit_visual', (select kv.data - 'clienteId' from public.kits_visuais kv where kv.cliente_id = cl.id limit 1),
      'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', ar.data->>'assetId', 'nome', ar.data->>'nome', 'pasta', ar.data->>'pasta') order by ar.data->>'em' desc nulls last)
          from (select * from public.arquivos x
                 where x.cliente_id = cl.id and x.data->>'assetId' is not null and x.data->>'tipo' like 'image/%'
                 order by x.data->>'em' desc nulls last limit 40) ar), '[]'::jsonb),
      -- Números reais das redes conectadas (vazio quando nenhuma conta está conectada).
      'metricas', public.meta_resumo(cl.id, coalesce(nullif(d.entrada->>'periodo_dias', '')::int, 30)),
      -- Concorrentes confirmados e o último estudo do Espião: só para quem planeja e para quem pesquisa.
      'concorrencia', case when d.agente_id in ('estrategista', 'espiao') then
        (select a.data - 'clienteId' - 'concorrencia' from public.analises a where a.id = cl.id || '-concorrentes') end,
      -- Posts que a equipe marcou como modelo: só para quem escreve, desenha ou planeja os próximos.
      'modelos', case when d.agente_id in ('redator', 'designer') or d.tipo = 'gerar_calendario' then public._modelos_do_cliente(cl.id) end
    ) into c from public.clientes cl where cl.id = d.cliente_id;
  end if;

  return jsonb_build_object(
    'id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
    'entrada', d.entrada, 'prioridade', d.prioridade, 'tentativa', d.tentativas + 1, 'cliente', c,
    'hoje', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'));
end $$;
revoke all on function public.especialista_pegar(text, text[]) from public;
grant execute on function public.especialista_pegar(text, text[]) to anon, authenticated;
