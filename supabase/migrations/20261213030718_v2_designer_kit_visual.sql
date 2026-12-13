-- Designer: nova tarefa "Criar kit visual" (rodada no Mac, com a assinatura).
-- O kit só é preenchido no portal depois da aprovação na fila. Nenhum dado é alterado além da lista de tarefas.
update public.agentes
   set autonomia = coalesce(autonomia, '{}'::jsonb) || '{"criar_kit_visual": "aprovar"}'::jsonb
 where id = 'designer';
