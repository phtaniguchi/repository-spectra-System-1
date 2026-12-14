-- Ajuste do resumo das métricas (meta_resumo):
--  * o período conta em dias de Brasília e termina ontem (antes usava a data UTC e cortava um dia);
--  * seguidores_inicio só aparece quando há uma foto de seguidores anterior à mais recente
--    (sem histórico, vem null, para o Analista não ler "crescimento zero").
create or replace function public.meta_resumo(p_cliente text, p_dias int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  with h as (select (now() at time zone 'America/Sao_Paulo')::date as hoje)
  select coalesce(jsonb_agg(r order by r->>'rede'), '[]'::jsonb) from (
    select jsonb_build_object(
      'rede', m.rede, 'conta', coalesce('@' || m.usuario, m.nome), 'status', m.status,
      'periodo_dias', p_dias,
      'periodo_de', h.hoje - p_dias, 'periodo_ate', h.hoje - 1,
      'ultimo_dia_com_dados', (select max(d.dia) from meta_metricas_diarias d where d.conexao_id = m.id),
      'seguidores_hoje', s.hoje_val,
      'seguidores_inicio', (select d.seguidores from meta_metricas_diarias d where d.conexao_id = m.id and d.seguidores is not null
                              and d.dia >= h.hoje - p_dias and d.dia < s.hoje_dia order by d.dia limit 1),
      'seguidores_inicio_dia', (select d.dia from meta_metricas_diarias d where d.conexao_id = m.id and d.seguidores is not null
                              and d.dia >= h.hoje - p_dias and d.dia < s.hoje_dia order by d.dia limit 1),
      'periodo', (select jsonb_build_object('dias_com_dados', count(*), 'alcance_somado', sum(d.alcance), 'visualizacoes', sum(d.visualizacoes),
                    'visitas_perfil', sum(d.visitas_perfil), 'interacoes', sum(d.interacoes), 'cliques_site', sum(d.cliques_site))
                  from meta_metricas_diarias d where d.conexao_id = m.id and d.dia between h.hoje - p_dias and h.hoje - 1),
      'periodo_anterior', (select jsonb_build_object('dias_com_dados', count(*), 'alcance_somado', sum(d.alcance), 'visualizacoes', sum(d.visualizacoes),
                    'visitas_perfil', sum(d.visitas_perfil), 'interacoes', sum(d.interacoes), 'cliques_site', sum(d.cliques_site))
                  from meta_metricas_diarias d where d.conexao_id = m.id and d.dia between h.hoje - 2 * p_dias and h.hoje - p_dias - 1),
      'publicacoes', coalesce((select jsonb_agg(x) from (
          select jsonb_build_object('data', to_char(p.publicado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'tipo', p.tipo,
                   'legenda', left(p.legenda, 140), 'alcance', p.alcance, 'visualizacoes', p.visualizacoes, 'curtidas', p.curtidas,
                   'comentarios', p.comentarios, 'salvos', p.salvos, 'compartilhamentos', p.compartilhamentos, 'link', p.link) x
            from meta_publicacoes p where p.conexao_id = m.id and p.publicado_em > now() - make_interval(days => p_dias)
           order by coalesce(p.alcance, p.visualizacoes, 0) desc limit 15) t), '[]'::jsonb)
    ) r
    from h, meta_conexoes m
    left join lateral (select d.seguidores hoje_val, d.dia hoje_dia from meta_metricas_diarias d
                        where d.conexao_id = m.id and d.seguidores is not null order by d.dia desc limit 1) s on true
    where m.cliente_id = p_cliente and m.status <> 'desconectada'
      and (auth.uid() is null or public.acesso('clientes'))   -- chamada interna (especialistas) ou equipe com acesso
  ) s;
$$;
revoke execute on function public.meta_resumo(text, int) from public, anon;
grant execute on function public.meta_resumo(text, int) to authenticated;
