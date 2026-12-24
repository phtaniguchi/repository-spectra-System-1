-- Designer: nova tarefa "Criar logo" (três opções; a equipe escolhe uma em Aprovações). Etapa 05 do Onboarding.
-- Só libera o tipo para o Diretor e para as automações. Nenhuma tabela nova e nenhum dado de cliente muda.
create or replace function public._passo_no_mac(p_agente text, p_acao text)
returns boolean language sql immutable as $$
  select (p_agente, p_acao) in (
    ('redator','escrever_post'), ('redator','reescrever_com_feedback'),
    ('estrategista','gerar_calendario'), ('estrategista','gerar_briefing'), ('estrategista','gerar_analise'),
    ('estrategista','buscar_datas'), ('estrategista','extrair_memoria'),
    ('espiao','sugerir_concorrentes'), ('espiao','estudar_concorrentes'),
    ('designer','criar_arte'), ('designer','criar_logo'), ('designer','criar_kit_visual'),
    ('gerente','planejar_semana'), ('financeiro','preparar_cobranca'),
    ('editor_video','preparar_pedido'), ('analista','analisar_resultados'));
$$;

update public.agentes
   set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"criar_logo": "aprovar"}'::jsonb
 where id = 'designer';
