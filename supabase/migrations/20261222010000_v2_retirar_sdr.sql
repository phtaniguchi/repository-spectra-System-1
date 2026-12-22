-- Retira o agente SDR: a venda é feita pessoalmente pela equipe (decisão do Pedro, 21/12/2026).
-- O CRM continua igual. O SDR nunca foi usado: sem execuções, aprovações nem pedidos. Se houver algum, nada é apagado.
do $$
begin
  if exists (select 1 from public.agente_execucoes where agente_id = 'sdr') or exists (select 1 from public.aprovacoes where agente_id = 'sdr')
     or exists (select 1 from public.demandas where agente_id = 'sdr') or exists (select 1 from public.propostas_habilidade where agente_id = 'sdr') then
    raise exception 'o SDR tem historico: revisar antes de apagar';
  end if;
  -- A automação "Lead novo no CRM" só chamava o SDR.
  delete from public.automacoes where passos @> '[{"agente_id": "sdr"}]' and jsonb_array_length(passos) = 1;
  if exists (select 1 from public.automacoes where passos @> '[{"agente_id": "sdr"}]') then raise exception 'outra automacao usa o SDR'; end if;
  delete from public.agentes where id = 'sdr';
end $$;
