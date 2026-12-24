-- Etapa 09 do Onboarding: estruturação do perfil (bio, destaques com capa e projeção do feed com 6 posts fictícios).
-- Um pedido só, "estruturar_perfil": no Mac o Redator escreve e o Designer monta. O resultado é interno e vai direto para a
-- etapa, sem Aprovações (pedido do Pedro). Mora em analises, id = '<cliente>-perfil': { perfil: true, atual, anterior }.
-- Nenhuma tabela nova, nada entra no calendário e nenhum dado existente muda.
create or replace function public._passo_no_mac(p_agente text, p_acao text)
returns boolean language sql immutable as $$
  select (p_agente, p_acao) in (
    ('redator','escrever_post'), ('redator','reescrever_com_feedback'),
    ('estrategista','gerar_calendario'), ('estrategista','gerar_briefing'), ('estrategista','gerar_analise'),
    ('estrategista','buscar_datas'), ('estrategista','extrair_memoria'),
    ('espiao','sugerir_concorrentes'), ('espiao','estudar_concorrentes'),
    ('designer','criar_arte'), ('designer','criar_logo'), ('designer','criar_kit_visual'), ('designer','estruturar_perfil'),
    ('gerente','planejar_semana'), ('financeiro','preparar_cobranca'),
    ('editor_video','preparar_pedido'), ('analista','analisar_resultados'));
$$;

update public.agentes
   set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"estruturar_perfil": "sozinho"}'::jsonb
 where id = 'designer';

-- O Mac devolve o perfil pronto. Guarda no cliente (a versão de antes fica em "anterior") e fecha o pedido.
create or replace function public.perfil_guardar(p_chave text, p_demanda uuid, p_perfil jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; doc text; antes jsonb;
begin
  k := public._especialista_chave(p_chave);
  if p_perfil is null or jsonb_typeof(p_perfil) <> 'object' or pg_column_size(p_perfil) > 60000 then raise exception 'perfil invalido'; end if;
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.agente_id <> 'designer' or d.tipo <> 'estruturar_perfil' or d.status <> 'em_producao' or d.cliente_id is null then raise exception 'pedido nao esta com o Designer'; end if;
  doc := d.cliente_id || '-perfil';
  select data->'atual' into antes from public.analises where id = doc for update;
  insert into public.analises (id, data) values (doc, jsonb_build_object('clienteId', d.cliente_id, 'perfil', true, 'atual', p_perfil, 'anterior', antes))
  on conflict (id) do update set data = excluded.data, atualizado_em = now();
  insert into public.agente_execucoes(agente_id, cliente_id, acao, gatilho, entrada, saida, status, duracao_ms, criado_por)
  values (d.agente_id, d.cliente_id, d.tipo, 'especialista:' || k.nome, jsonb_build_object('demanda_id', d.id, 'instrucao', d.instrucoes) || d.entrada,
          p_perfil, 'concluida', (extract(epoch from (now() - coalesce(d.pego_em, now()))) * 1000)::int, d.criado_por);
  update public.demandas set status = 'entregue', entregue_em = now(), resultado = jsonb_build_object('resumo', coalesce(p_perfil->>'resumo', 'Perfil montado.')), erro = null, atualizado_em = now() where id = d.id;
end $$;
revoke all on function public.perfil_guardar(text, uuid, jsonb) from public;
grant execute on function public.perfil_guardar(text, uuid, jsonb) to anon, authenticated;
