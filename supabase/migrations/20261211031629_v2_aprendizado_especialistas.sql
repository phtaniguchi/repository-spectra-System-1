-- Fase 3 dos especialistas: aprendizado.
-- 1) O retorno da fila de aprovação (aprovado / ajuste / rejeitado + comentário) volta para o especialista,
--    que revisa o que aprendeu sobre o ofício.
-- 2) Mudanças em habilidades viram proposta no portal; só o administrador aprova; o Mac aplica a aprovada.

-- 1. Retorno: marca quando o especialista já refletiu sobre a decisão de uma entrega
alter table public.demandas add column if not exists retorno_em timestamptz;
create index if not exists demandas_retorno_idx on public.demandas (agente_id) where retorno_em is null and aprovacao_id is not null;

-- 2. Propostas de habilidade
create table if not exists public.propostas_habilidade (
  id uuid primary key default gen_random_uuid(),
  agente_id text not null references public.agentes(id) on delete cascade,
  habilidade text not null check (habilidade ~ '^[a-z0-9][a-z0-9-]{0,40}$'),
  motivo text not null default '',
  texto_atual text,
  texto_novo text not null,
  demanda_id uuid references public.demandas(id) on delete set null,
  status text not null default 'pendente' check (status in ('pendente','aprovada','rejeitada','aplicada','erro')),
  comentario text,
  decidido_por uuid,
  decidido_em timestamptz,
  aplicada_em timestamptz,
  erro text,
  criado_em timestamptz not null default now()
);
create index if not exists propostas_status_idx on public.propostas_habilidade (status, criado_em desc);

alter table public.propostas_habilidade enable row level security;
create policy "equipe le propostas" on public.propostas_habilidade for select to authenticated using (is_team());
create policy "admin decide propostas" on public.propostas_habilidade for update to authenticated using (is_admin()) with check (is_admin());

do $$
begin
  begin execute 'alter publication supabase_realtime add table public.propostas_habilidade';
  exception when duplicate_object then null; end;
end $$;

-- 3. Funções que o Mac chama com a chave
-- Decisões ainda não refletidas pelo especialista (até 5, mais antigas primeiro).
create or replace function public.especialista_retornos(p_chave text, p_agentes text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  k := public._especialista_chave(p_chave);
  return coalesce((
    select jsonb_agg(x order by x->>'decidido_em') from (
      select jsonb_build_object(
        'demanda_id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
        'entrega', a.conteudo, 'decisao', a.status, 'comentario', a.feedback, 'decidido_em', a.decidido_em,
        'cliente', (select jsonb_build_object('nome', c.data->>'nome', 'segmento', c.data->>'segmento') from public.clientes c where c.id = d.cliente_id)
      ) x
      from public.demandas d join public.aprovacoes a on a.id = d.aprovacao_id
      where d.retorno_em is null and d.agente_id = any(p_agentes) and a.status in ('aprovado','ajuste','rejeitado')
      order by a.decidido_em
      limit 5
    ) t), '[]'::jsonb);
end $$;

create or replace function public.especialista_retorno_feito(p_chave text, p_demanda uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  k := public._especialista_chave(p_chave);
  update public.demandas set retorno_em = now() where id = p_demanda and retorno_em is null;
end $$;

-- O especialista propõe mudar (ou criar) uma habilidade. Nunca entra sozinho: fica pendente para o administrador.
create or replace function public.especialista_propor(
  p_chave text, p_agente text, p_habilidade text, p_motivo text, p_texto_atual text, p_texto_novo text, p_demanda uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; novo uuid;
begin
  k := public._especialista_chave(p_chave);
  if coalesce(trim(p_texto_novo), '') = '' or length(p_texto_novo) > 20000 or length(coalesce(p_texto_atual, '')) > 20000 then
    raise exception 'proposta invalida';
  end if;
  -- Evita enxurrada: no máximo 5 pendentes por especialista.
  if (select count(*) from public.propostas_habilidade where agente_id = p_agente and status = 'pendente') >= 5 then
    return null;
  end if;
  insert into public.propostas_habilidade(agente_id, habilidade, motivo, texto_atual, texto_novo, demanda_id)
  values (p_agente, p_habilidade, left(coalesce(p_motivo, ''), 2000), p_texto_atual, p_texto_novo, p_demanda)
  returning id into novo;
  return novo;
end $$;

-- Propostas aprovadas que o Mac ainda precisa aplicar.
create or replace function public.especialista_propostas_aprovadas(p_chave text, p_agentes text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  k := public._especialista_chave(p_chave);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'agente_id', agente_id, 'habilidade', habilidade, 'texto_novo', texto_novo) order by decidido_em)
    from public.propostas_habilidade where status = 'aprovada' and agente_id = any(p_agentes)), '[]'::jsonb);
end $$;

create or replace function public.especialista_proposta_aplicada(p_chave text, p_proposta uuid, p_ok boolean, p_erro text default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  k := public._especialista_chave(p_chave);
  update public.propostas_habilidade
     set status = case when p_ok then 'aplicada' else 'erro' end,
         aplicada_em = case when p_ok then now() else null end,
         erro = case when p_ok then null else left(coalesce(p_erro, 'Erro sem detalhe.'), 1000) end
   where id = p_proposta and status = 'aprovada';
end $$;

-- 4. Quem pode chamar
revoke all on function public.especialista_retornos(text, text[]) from public;
revoke all on function public.especialista_retorno_feito(text, uuid) from public;
revoke all on function public.especialista_propor(text, text, text, text, text, text, uuid) from public;
revoke all on function public.especialista_propostas_aprovadas(text, text[]) from public;
revoke all on function public.especialista_proposta_aplicada(text, uuid, boolean, text) from public;
grant execute on function public.especialista_retornos(text, text[]) to anon, authenticated;
grant execute on function public.especialista_retorno_feito(text, uuid) to anon, authenticated;
grant execute on function public.especialista_propor(text, text, text, text, text, text, uuid) to anon, authenticated;
grant execute on function public.especialista_propostas_aprovadas(text, text[]) to anon, authenticated;
grant execute on function public.especialista_proposta_aplicada(text, uuid, boolean, text) to anon, authenticated;
