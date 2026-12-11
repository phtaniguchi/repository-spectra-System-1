-- Fase 1 dos especialistas: fila de demandas, chave do Mac e batimento.
-- A equipe pede pelo portal; o Mac do Pedro pega a demanda com uma chave secreta,
-- produz e entrega. A entrega sempre cai na fila de aprovação (nada vai direto ao cliente).

-- 1. Fila de demandas
create table if not exists public.demandas (
  id uuid primary key default gen_random_uuid(),
  agente_id text not null references public.agentes(id) on delete cascade,
  cliente_id text,
  tipo text not null,
  titulo text not null,
  instrucoes text not null default '',
  entrada jsonb not null default '{}'::jsonb,
  prioridade text not null default 'normal' check (prioridade in ('alta','normal','baixa')),
  status text not null default 'na_fila'
    check (status in ('na_fila','em_producao','entregue','erro','aguardando_cota','cancelada')),
  tentativas int not null default 0,
  pego_por text,
  pego_em timestamptz,
  entregue_em timestamptz,
  resultado jsonb,
  arquivos jsonb not null default '[]'::jsonb,
  erro text,
  aprovacao_id uuid references public.aprovacoes(id) on delete set null,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists demandas_cliente_idx on public.demandas (cliente_id);
create index if not exists demandas_fila_idx on public.demandas (agente_id, status, criado_em);

alter table public.demandas enable row level security;
create policy "equipe acessa" on public.demandas for all to authenticated using (is_team()) with check (is_team());

-- 2. Chaves dos Macs (só o resumo criptográfico fica guardado; a chave aparece uma única vez)
create table if not exists public.especialistas_chaves (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  chave_hash text not null unique,
  ativo boolean not null default true,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
alter table public.especialistas_chaves enable row level security;
create policy "admin le chaves" on public.especialistas_chaves for select to authenticated using (is_admin());
create policy "admin desativa chaves" on public.especialistas_chaves for update to authenticated using (is_admin()) with check (is_admin());

-- 3. Batimento: o Mac avisa que está ligado (indicador "Mac do Pedro online")
create table if not exists public.especialistas_batimento (
  chave_id uuid primary key references public.especialistas_chaves(id) on delete cascade,
  nome text not null,
  visto_em timestamptz not null default now(),
  info jsonb not null default '{}'::jsonb
);
alter table public.especialistas_batimento enable row level security;
create policy "equipe le batimento" on public.especialistas_batimento for select to authenticated using (is_team());

do $$
declare t text;
begin
  foreach t in array array['demandas','especialistas_batimento'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- 4. Funções
-- Confere a chave do Mac. Uso interno: não fica exposta para chamada direta.
create or replace function public._especialista_chave(p_chave text) returns public.especialistas_chaves
language plpgsql stable security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  select * into k from public.especialistas_chaves
   where chave_hash = encode(extensions.digest(coalesce(p_chave, ''), 'sha256'), 'hex') and ativo;
  if k.id is null then raise exception 'chave invalida' using errcode = '28000'; end if;
  return k;
end $$;

-- Administrador gera uma chave nova. Ela é devolvida uma única vez.
create or replace function public.gerar_chave_especialista(p_nome text) returns text
language plpgsql security definer set search_path = public as $$
declare chave text;
begin
  if not is_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  chave := 'spx_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.especialistas_chaves(nome, chave_hash)
  values (coalesce(nullif(trim(p_nome), ''), 'Mac'), encode(extensions.digest(chave, 'sha256'), 'hex'));
  return chave;
end $$;

-- O Mac avisa que está ligado.
create or replace function public.especialista_batimento(p_chave text, p_info jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves;
begin
  k := public._especialista_chave(p_chave);
  insert into public.especialistas_batimento(chave_id, nome, visto_em, info)
  values (k.id, k.nome, now(), coalesce(p_info, '{}'::jsonb))
  on conflict (chave_id) do update set nome = excluded.nome, visto_em = now(), info = excluded.info;
end $$;

-- O Mac pega a próxima demanda de um dos especialistas que ele roda.
-- Cada demanda é reservada para um só (for update skip locked).
-- Devolve só o que a demanda precisa: o pedido, o cliente e o cérebro da marca dele.
create or replace function public.especialista_pegar(p_chave text, p_agentes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; c jsonb;
begin
  k := public._especialista_chave(p_chave);

  -- Demanda travada há mais de 45 min (Mac desligou no meio) volta para a fila; após 3 tentativas vira erro.
  update public.demandas set
    status = case when tentativas >= 3 then 'erro' else 'na_fila' end,
    erro = case when tentativas >= 3 then 'Parou no meio 3 vezes.' else erro end,
    atualizado_em = now()
  where status = 'em_producao' and pego_em < now() - interval '45 minutes';

  -- Quem esperava cota tenta de novo depois de 1 hora.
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
      'id', cl.id, 'nome', cl.data->>'nome', 'segmento', cl.data->>'segmento', 'handle', cl.data->>'handle', 'tipo', cl.data->>'tipo',
      'memoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', m.categoria, 'texto', m.texto) order by m.criado_em)
                  from public.marca_memoria m where m.cliente_id = cl.id and m.ativo), '[]'::jsonb),
      'briefing', (select b.data->>'respostas' from public.briefings b where b.cliente_id = cl.id limit 1)
    ) into c from public.clientes cl where cl.id = d.cliente_id;
  end if;

  return jsonb_build_object(
    'id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
    'entrada', d.entrada, 'prioridade', d.prioridade, 'tentativa', d.tentativas + 1, 'cliente', c);
end $$;

-- O Mac entrega o resultado. Vira uma execução e um item na fila de aprovação.
create or replace function public.especialista_entregar(
  p_chave text, p_demanda uuid, p_conteudo jsonb, p_checagens jsonb default null, p_arquivos jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas; ex uuid; ap uuid;
begin
  k := public._especialista_chave(p_chave);
  if jsonb_typeof(p_conteudo) is distinct from 'object' then raise exception 'conteudo invalido'; end if;
  if pg_column_size(p_conteudo) > 1000000 then raise exception 'conteudo grande demais'; end if;

  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.status <> 'em_producao' then raise exception 'demanda nao esta em producao'; end if;

  insert into public.agente_execucoes(agente_id, cliente_id, acao, gatilho, entrada, saida, status, duracao_ms, criado_por)
  values (d.agente_id, d.cliente_id, d.tipo, 'especialista:' || k.nome,
          jsonb_build_object('demanda_id', d.id, 'instrucao', d.instrucoes) || d.entrada, p_conteudo, 'aguardando_aprovacao',
          (extract(epoch from (now() - coalesce(d.pego_em, now()))) * 1000)::int, d.criado_por)
  returning id into ex;

  insert into public.aprovacoes(execucao_id, agente_id, cliente_id, tipo, titulo, resumo, conteudo, checagens, prioridade)
  values (ex, d.agente_id, d.cliente_id, d.tipo, coalesce(nullif(p_conteudo->>'titulo', ''), d.titulo),
          p_conteudo->>'resumo', p_conteudo, p_checagens, d.prioridade)
  returning id into ap;

  update public.demandas set status = 'entregue', entregue_em = now(), resultado = p_conteudo,
    arquivos = coalesce(p_arquivos, '[]'::jsonb), aprovacao_id = ap, erro = null, atualizado_em = now()
  where id = d.id;
  return ap;
end $$;

-- O Mac avisa que não conseguiu. motivo 'cota' = assinatura no limite (espera, nunca troca para API).
create or replace function public.especialista_falhar(p_chave text, p_demanda uuid, p_motivo text, p_erro text default null) returns void
language plpgsql security definer set search_path = public as $$
declare k public.especialistas_chaves; d public.demandas;
begin
  k := public._especialista_chave(p_chave);
  select * into d from public.demandas where id = p_demanda for update;
  if d.id is null or d.status <> 'em_producao' then raise exception 'demanda nao esta em producao'; end if;
  update public.demandas set
    status = case when p_motivo = 'cota' then 'aguardando_cota' when d.tentativas >= 3 then 'erro' else 'na_fila' end,
    tentativas = case when p_motivo = 'cota' then greatest(d.tentativas - 1, 0) else d.tentativas end,
    erro = left(coalesce(p_erro, case when p_motivo = 'cota' then 'Cota da assinatura atingida.' else 'Erro sem detalhe.' end), 2000),
    atualizado_em = now()
  where id = d.id;
end $$;

-- 5. Quem pode chamar cada função
revoke all on function public._especialista_chave(text) from public, anon, authenticated;
revoke all on function public.gerar_chave_especialista(text) from public, anon;
grant execute on function public.gerar_chave_especialista(text) to authenticated;
revoke all on function public.especialista_batimento(text, jsonb) from public;
revoke all on function public.especialista_pegar(text, text[]) from public;
revoke all on function public.especialista_entregar(text, uuid, jsonb, jsonb, jsonb) from public;
revoke all on function public.especialista_falhar(text, uuid, text, text) from public;
grant execute on function public.especialista_batimento(text, jsonb) to anon, authenticated;
grant execute on function public.especialista_pegar(text, text[]) to anon, authenticated;
grant execute on function public.especialista_entregar(text, uuid, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.especialista_falhar(text, uuid, text, text) to anon, authenticated;
