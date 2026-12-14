-- Métricas da Meta (parte 2 da conexão): todo dia às 6h (Brasília) a função meta-metricas lê os números das contas
-- conectadas e guarda aqui. A equipe vê na aba Redes; o Analista recebe o resumo no contexto do cliente.
-- Nada aqui publica nada: só leitura.
-- Para desfazer: cron.unschedule('spectra-metricas-meta'); drop das 2 tabelas e das funções abaixo;
-- delete from vault.secrets where name = 'meta_metricas_cron'.

create extension if not exists pg_net;

-- 1. Números da conta por dia (um registro por conta e dia)
create table if not exists public.meta_metricas_diarias (
  id uuid primary key default gen_random_uuid(),
  conexao_id uuid not null references public.meta_conexoes(id) on delete cascade,
  cliente_id text not null references public.clientes(id) on delete cascade,
  rede text not null check (rede in ('instagram','facebook')),
  dia date not null,
  seguidores int,            -- total no fim do dia
  alcance int,               -- contas alcançadas no dia
  visualizacoes int,         -- visualizações de conteúdo no dia
  visitas_perfil int,
  interacoes int,            -- curtidas + comentários + salvos + compartilhamentos
  contas_engajadas int,
  cliques_site int,
  extras jsonb not null default '{}'::jsonb,   -- outros números que a Meta devolver
  coletado_em timestamptz not null default now(),
  unique (conexao_id, dia)
);
create index if not exists meta_metricas_diarias_cliente_idx on public.meta_metricas_diarias (cliente_id, dia desc);
alter table public.meta_metricas_diarias enable row level security;
drop policy if exists "equipe le metricas" on public.meta_metricas_diarias;
create policy "equipe le metricas" on public.meta_metricas_diarias for select to authenticated using (public.acesso('clientes'));

-- 2. Publicações e seus números (atualizados enquanto a publicação tiver até 30 dias)
create table if not exists public.meta_publicacoes (
  id uuid primary key default gen_random_uuid(),
  conexao_id uuid not null references public.meta_conexoes(id) on delete cascade,
  cliente_id text not null references public.clientes(id) on delete cascade,
  rede text not null check (rede in ('instagram','facebook')),
  midia_id text not null,
  publicado_em timestamptz,
  tipo text,                 -- FEED, REELS, STORY, CAROUSEL_ALBUM…
  legenda text,
  link text,
  miniatura text,
  alcance int,
  visualizacoes int,
  curtidas int,
  comentarios int,
  salvos int,
  compartilhamentos int,
  interacoes int,
  atualizado_em timestamptz not null default now(),
  unique (conexao_id, midia_id)
);
create index if not exists meta_publicacoes_cliente_idx on public.meta_publicacoes (cliente_id, publicado_em desc);
alter table public.meta_publicacoes enable row level security;
drop policy if exists "equipe le publicacoes" on public.meta_publicacoes;
create policy "equipe le publicacoes" on public.meta_publicacoes for select to authenticated using (public.acesso('clientes'));

do $$ begin
  begin alter publication supabase_realtime add table public.meta_metricas_diarias; exception when others then null; end;
end $$;

-- Quando a última leitura aconteceu (para a tela mostrar "atualizado às…")
alter table public.meta_conexoes add column if not exists metricas_em timestamptz;
alter table public.meta_conexoes add column if not exists metricas_erro text;

-- 3. Resumo para o Analista: totais do período, comparação com o período anterior e os melhores posts.
create or replace function public.meta_resumo(p_cliente text, p_dias int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r->>'rede'), '[]'::jsonb) from (
    select jsonb_build_object(
      'rede', m.rede, 'conta', coalesce('@' || m.usuario, m.nome), 'status', m.status,
      'periodo_dias', p_dias,
      'ultimo_dia_com_dados', (select max(d.dia) from meta_metricas_diarias d where d.conexao_id = m.id),
      'seguidores_hoje', (select d.seguidores from meta_metricas_diarias d where d.conexao_id = m.id and d.seguidores is not null order by d.dia desc limit 1),
      'seguidores_inicio', (select d.seguidores from meta_metricas_diarias d where d.conexao_id = m.id and d.seguidores is not null
                              and d.dia >= current_date - p_dias order by d.dia limit 1),
      'periodo', (select jsonb_build_object('dias_com_dados', count(*), 'alcance_somado', sum(d.alcance), 'visualizacoes', sum(d.visualizacoes),
                    'visitas_perfil', sum(d.visitas_perfil), 'interacoes', sum(d.interacoes), 'cliques_site', sum(d.cliques_site))
                  from meta_metricas_diarias d where d.conexao_id = m.id and d.dia > current_date - p_dias - 1),
      'periodo_anterior', (select jsonb_build_object('dias_com_dados', count(*), 'alcance_somado', sum(d.alcance), 'visualizacoes', sum(d.visualizacoes),
                    'visitas_perfil', sum(d.visitas_perfil), 'interacoes', sum(d.interacoes), 'cliques_site', sum(d.cliques_site))
                  from meta_metricas_diarias d where d.conexao_id = m.id
                   and d.dia > current_date - 2 * p_dias - 1 and d.dia <= current_date - p_dias - 1),
      'publicacoes', coalesce((select jsonb_agg(x) from (
          select jsonb_build_object('data', to_char(p.publicado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'tipo', p.tipo,
                   'legenda', left(p.legenda, 140), 'alcance', p.alcance, 'visualizacoes', p.visualizacoes, 'curtidas', p.curtidas,
                   'comentarios', p.comentarios, 'salvos', p.salvos, 'compartilhamentos', p.compartilhamentos, 'link', p.link) x
            from meta_publicacoes p where p.conexao_id = m.id and p.publicado_em > now() - make_interval(days => p_dias)
           order by coalesce(p.alcance, p.visualizacoes, 0) desc limit 15) t), '[]'::jsonb)
    ) r
    from meta_conexoes m where m.cliente_id = p_cliente and m.status <> 'desconectada'
     and (auth.uid() is null or public.acesso('clientes'))   -- chamada interna (especialistas) ou equipe com acesso
  ) s;
$$;
revoke execute on function public.meta_resumo(text, int) from public, anon;
grant execute on function public.meta_resumo(text, int) to authenticated;

-- 4. Contexto dos especialistas ganha 'metricas' (últimos 30 dias). Corpo igual ao anterior + uma linha.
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
      'metricas', public.meta_resumo(cl.id, coalesce(nullif(d.entrada->>'periodo_dias', '')::int, 30))
    ) into c from public.clientes cl where cl.id = d.cliente_id;
  end if;

  return jsonb_build_object(
    'id', d.id, 'agente_id', d.agente_id, 'tipo', d.tipo, 'titulo', d.titulo, 'instrucoes', d.instrucoes,
    'entrada', d.entrada, 'prioridade', d.prioridade, 'tentativa', d.tentativas + 1, 'cliente', c,
    'hoje', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'));
end $$;
revoke all on function public.especialista_pegar(text, text[]) from public;
grant execute on function public.especialista_pegar(text, text[]) to anon, authenticated;

-- 5. Leitura diária: o cron chama a função meta-metricas com uma senha gerada aqui e guardada no cofre (vault).
--    A função confere a senha por _meta_cron_ok (só o servidor chama).
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'meta_metricas_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'meta_metricas_cron', 'Senha do cron das métricas da Meta');
  end if;
end $$;

create or replace function public._meta_cron_ok(p_senha text)
returns boolean language sql stable security definer set search_path = public, vault as $$
  select exists(select 1 from vault.decrypted_secrets where name = 'meta_metricas_cron' and decrypted_secret = p_senha);
$$;
revoke execute on function public._meta_cron_ok(text) from public, anon, authenticated;

create or replace function public._meta_metricas_disparar()
returns void language plpgsql security definer set search_path = public, vault as $$
begin
  perform net.http_post(
    url := 'https://lqlnsbnafbccyesdaqhj.supabase.co/functions/v1/meta-metricas',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_metricas_cron')),
    body := '{"todas": true}'::jsonb,
    timeout_milliseconds := 120000);
end $$;
revoke execute on function public._meta_metricas_disparar() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'spectra-metricas-meta';
select cron.schedule('spectra-metricas-meta', '0 9 * * *', 'select public._meta_metricas_disparar()');  -- 9h UTC = 6h Brasília
