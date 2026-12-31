-- Financeiro da agência: contratos, despesas, equipe por projeto, pagamentos e quem vê os valores.
-- Só quem o administrador escolher lê estas tabelas (padrão: só ele). Os valores saem da ficha do cliente e do CRM,
-- que a equipe lê, e passam a morar aqui. Nada é apagado: a mensalidade vira contrato, os valores do CRM vão para fin_crm.
--   fin_contratos  o que o cliente paga     { clienteId, servico, valor, cada: 0|1|3|6|12 (meses; 0 = uma vez), inicio, dia, fim, forma, anexo }
--   fin_despesas   o que a agência paga     { nome, categoria, valor, cada, inicio, dia, fim, clientes: [] (vazio = geral) }
--   fin_equipe     quem recebe por projeto  { nome, funcao, dia, inicio, fim, regras: [{ clienteId ('' = todos/geral), tipo: 'pct'|'fixo', valor }] }
--   fin_baixas     o que já foi pago        id "<tipo>_<ref>_<AAAA-MM>", { tipo, ref, mes, valor, pagoEm, cobradoEm }
--   fin_crm        valores da oportunidade  id = oportunidade, { valor, contratos }
--   fin_config     linha "geral"            { quemVe: 'eu'|'escolhidos'|'equipe', pessoas: { <uid>: 'ver'|'lancar' }, metaSobra, pix }
do $$
declare t text;
begin
  foreach t in array array['fin_contratos','fin_despesas','fin_equipe','fin_baixas','fin_crm','fin_config'] loop
    execute format('create table public.%I (id text primary key, data jsonb not null default ''{}''::jsonb, atualizado_em timestamptz not null default now())', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    begin execute format('alter publication supabase_realtime add table public.%I', t); exception when others then null; end;
  end loop;
end $$;
alter table public.fin_contratos add column cliente_id text generated always as (data ->> 'clienteId') stored;
create index fin_contratos_cliente_idx on public.fin_contratos (cliente_id);

-- Quem vê e quem lança.
create or replace function public.fin_ver()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_team() and exists(
    select 1 from public.fin_config where id = 'geral'
       and (data->>'quemVe' = 'equipe' or (data->>'quemVe' = 'escolhidos' and data->'pessoas'->>(auth.uid()::text) in ('ver', 'lancar')))));
$$;
create or replace function public.fin_lancar()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_team() and exists(
    select 1 from public.fin_config where id = 'geral' and data->>'quemVe' = 'escolhidos' and data->'pessoas'->>(auth.uid()::text) = 'lancar'));
$$;
create or replace function public.fin_acesso()
returns text language sql stable security definer set search_path = public as $$
  select case when public.fin_lancar() then 'lancar' when public.fin_ver() then 'ver' else 'nao' end;
$$;
revoke all on function public.fin_ver(), public.fin_lancar(), public.fin_acesso() from public, anon;
grant execute on function public.fin_ver(), public.fin_lancar(), public.fin_acesso() to authenticated;

do $$
declare t text; quem text;
begin
  foreach t in array array['fin_contratos','fin_despesas','fin_equipe','fin_baixas','fin_crm','fin_config'] loop
    quem := case when t = 'fin_config' then 'public.is_admin()' else 'public.fin_lancar()' end;
    execute format('create policy "financeiro: ler" on public.%I for select to authenticated using (public.fin_ver())', t);
    execute format('create policy "financeiro: criar" on public.%I for insert to authenticated with check (%s)', t, quem);
    execute format('create policy "financeiro: alterar" on public.%I for update to authenticated using (%s) with check (%s)', t, quem, quem);
    execute format('create policy "financeiro: apagar" on public.%I for delete to authenticated using (%s)', t, quem);
  end loop;
end $$;

-- Contrato assinado: pasta privada, fora de "midias" (que é pública por endereço).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('financeiro', 'financeiro', false, 20971520, array['application/pdf']) on conflict (id) do nothing;
create policy "financeiro: ver contrato" on storage.objects for select to authenticated using (bucket_id = 'financeiro' and public.fin_ver());
create policy "financeiro: enviar contrato" on storage.objects for insert to authenticated with check (bucket_id = 'financeiro' and public.fin_lancar());
create policy "financeiro: apagar contrato" on storage.objects for delete to authenticated using (bucket_id = 'financeiro' and public.fin_lancar());

create or replace function public.merge_doc(p_table text, p_id text, p_patch jsonb)
 returns void language plpgsql set search_path to 'public'
as $$
declare n int;
begin
  if p_table not in ('oportunidades','clientes','posts','post_conversa','criativo','arquivos','mensagens','briefings','config','atividades',
                     'tarefas','grupos_tarefa','pessoas','pedidos_video','datas_estrategicas','kits_visuais','analises','captacoes','notificacoes',
                     'fin_contratos','fin_despesas','fin_equipe','fin_baixas','fin_config') then
    raise exception 'tabela invalida';
  end if;
  execute format('update public.%I set data = data || $1, atualizado_em = now() where id = $2', p_table) using p_patch, p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'documento nao encontrado' using errcode = 'P0002'; end if;
end $$;

-- 1. Ficha do cliente: a mensalidade que já existe vira contrato (dia 10, para conferir) e a ficha nunca mais guarda valor.
insert into public.fin_contratos (id, data)
select 'ficha-' || id, jsonb_build_object('clienteId', id, 'servico', 'Mensalidade', 'valor', v, 'cada', 1, 'dia', 10,
         'inicio', to_char(date_trunc('month', (now() at time zone 'America/Sao_Paulo') + interval '1 month'), 'YYYY-MM-DD'), 'forma', 'PIX', 'conferir', true)
  from (select id, coalesce(nullif((data->'meta'->>'mensalidade')::numeric, 0), (data->>'mrr')::numeric, 0) v
          from public.clientes where coalesce((data->>'excluido')::boolean, false) = false) x where v > 0;

create or replace function public._cliente_sem_valores()
returns trigger language plpgsql set search_path = public as $$
begin
  new.data := new.data - 'mrr' - 'pontual' - 'contratos';
  if jsonb_typeof(new.data->'meta') = 'object' then new.data := jsonb_set(new.data, '{meta}', (new.data->'meta') - 'mensalidade'); end if;
  return new;
end $$;
create trigger cliente_sem_valores before insert or update on public.clientes for each row execute function public._cliente_sem_valores();
update public.clientes set data = data where data ?| array['mrr','pontual','contratos'] or data->'meta' ? 'mensalidade';

-- 1b. A equipe recebe por projeto todo mês, enquanto o cliente está ativo. O banco anota quando ele saiu e quando voltou,
--     para os meses já trabalhados não mudarem. "de" vazio = nunca esteve ativo desde que isto existe.
create or replace function public._cliente_fora_de()
returns trigger language plpgsql set search_path = public as $$
declare hoje text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
  fora boolean := coalesce(new.data->>'status', 'Ativo') <> 'Ativo' or coalesce((new.data->>'excluido')::boolean, false);
  l jsonb := case when tg_op = 'UPDATE' then coalesce(old.data->'foraDe', '[]'::jsonb) else '[]'::jsonb end;
  aberto boolean := jsonb_array_length(l) > 0 and l->-1->>'ate' is null;
begin
  if fora and not aberto then
    l := l || jsonb_build_array(jsonb_build_object('de', case when tg_op = 'UPDATE' and coalesce(current_setting('spectra.fora_inicial', true), '') <> '1' then hoje end, 'ate', null));
  elsif not fora and aberto then l := jsonb_set(l, '{-1,ate}', to_jsonb(hoje)); end if;
  new.data := case when jsonb_array_length(l) = 0 then new.data - 'foraDe' else jsonb_set(new.data, '{foraDe}', l) end;
  return new;
end $$;
create trigger cliente_fora_de before insert or update on public.clientes for each row execute function public._cliente_fora_de();
revoke all on function public._cliente_fora_de() from public, anon, authenticated;
select set_config('spectra.fora_inicial', '1', true);
update public.clientes set data = data where coalesce(data->>'status', 'Ativo') <> 'Ativo' or coalesce((data->>'excluido')::boolean, false);
select set_config('spectra.fora_inicial', '', true);

-- 2. CRM: valor e contratos da oportunidade são guardados em fin_crm. O portal continua gravando na oportunidade; o banco separa.
--    Quem não pode lançar não muda valor nenhum: o que vier dessa pessoa é ignorado.
create or replace function public._oportunidade_sem_valores()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.data ?| array['valor','contratos'] then
    if auth.uid() is null or public.fin_lancar() then
      insert into public.fin_crm (id, data) values (new.id,
          (case when new.data ? 'valor' then jsonb_build_object('valor', new.data->'valor') else '{}'::jsonb end)
          || (case when new.data ? 'contratos' then jsonb_build_object('contratos', new.data->'contratos') else '{}'::jsonb end))
        on conflict (id) do update set data = fin_crm.data || excluded.data, atualizado_em = now();
    end if;
    new.data := new.data - 'valor' - 'contratos';
  end if;
  return new;
end $$;
create trigger oportunidade_sem_valores before insert or update on public.oportunidades for each row execute function public._oportunidade_sem_valores();
create or replace function public._oportunidade_apaga_valores()
returns trigger language plpgsql security definer set search_path = public as $$
begin delete from public.fin_crm where id = old.id; return old; end $$;
create trigger oportunidade_apaga_valores after delete on public.oportunidades for each row execute function public._oportunidade_apaga_valores();
update public.oportunidades set data = data where data ?| array['valor','contratos'];

-- 3. Oportunidade ganha: os contratos ativos dela entram no Financeiro, mesmo quando quem marcou não vê valores. Repetir não duplica.
create or replace function public.fin_contratos_do_crm(p_opp text, p_cliente text)
returns int language plpgsql security definer set search_path = public as $$
declare k jsonb; i int; n int := 0; passo int; vezes int; ini date;
begin
  if not public.acesso('crm', true) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not exists (select 1 from public.oportunidades where id = p_opp and data->>'estagio' = 'ganho')
     or not exists (select 1 from public.clientes where id = p_cliente) then return 0; end if;
  for k, i in select c.value, c.ordinality from public.fin_crm f, jsonb_array_elements(coalesce(f.data->'contratos', '[]'::jsonb)) with ordinality c where f.id = p_opp loop
    continue when k->>'status' is distinct from 'Ativo' or coalesce(nullif(k->>'valor', '')::numeric, 0) <= 0;
    vezes := coalesce(nullif(k->>'repeticoes', '')::int, 0);
    passo := case when k->>'periodicidade' = 'Única' or (k->>'tipo' = 'pontual' and vezes <= 1) then 0
                  else case k->>'periodicidade' when 'Trimestral' then 3 when 'Semestral' then 6 when 'Anual' then 12 else 1 end end;
    ini := coalesce(nullif(k->>'primeiraCobranca', ''), nullif(k->>'inicio', ''), to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'))::date;
    insert into public.fin_contratos (id, data) values ('crm-' || p_opp || '-' || i, jsonb_strip_nulls(jsonb_build_object(
        'clienteId', p_cliente, 'servico', coalesce(nullif(k->>'titulo', ''), k->'servicos'->>0, 'Contrato'), 'valor', (k->>'valor')::numeric, 'cada', passo,
        'inicio', ini, 'dia', extract(day from ini)::int, 'forma', k->>'pagamento',
        'fim', case when passo > 0 and vezes > 0 then to_char(ini + make_interval(months => passo * (vezes - 1)), 'YYYY-MM-DD') else nullif(k->>'fim', '') end)))
      on conflict (id) do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.fin_contratos_do_crm(text, text) from public, anon;
grant execute on function public.fin_contratos_do_crm(text, text) to authenticated;
revoke all on function public._oportunidade_sem_valores(), public._oportunidade_apaga_valores(), public._cliente_sem_valores() from public, anon, authenticated;

-- 4. Pedidos aos agentes são lidos por quem tem a área Agentes: a cobrança não leva mais valores. Quem avisa e prepara é a tela Financeiro.
do $$
declare d text := pg_get_functiondef('public._entrada_automatica'::regproc); a int; b int;
begin
  a := strpos(d, 'when ''preparar_cobranca'' then'); b := strpos(d, 'when ''planejar_semana'' then');
  if a = 0 or b < a then raise exception '_entrada_automatica mudou: reveja o trecho da cobrança'; end if;
  execute left(d, a - 1) || 'when ''preparar_cobranca'' then jsonb_build_object(''mes'', to_char(hoje, ''YYYY-MM''), ''clientes'', ''[]''::jsonb,
      ''aviso'', ''Os valores ficam só na área Financeiro do portal, que já mostra quem está atrasado e abre a mensagem pronta. Diga isso e não peça valores.'')
    ' || substr(d, b);
end $$;
update public.automacoes set descricao = 'Substituída pela área Financeiro, que mostra os atrasos e prepara a mensagem. Pode ficar desligada.', ativo = false
 where nome = 'Cobrança mensal';
