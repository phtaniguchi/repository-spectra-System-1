create table if not exists public.agentes (
  id text primary key,
  nome text not null,
  funcao text not null,
  descricao text not null default '',
  ferramentas text[] not null default '{}',
  autonomia jsonb not null default '{}'::jsonb,
  modelo text not null default 'claude-sonnet-5-5',
  ativo boolean not null default true,
  limite_custo_mensal numeric not null default 50,
  prompt_sistema text not null default '',
  cor text not null default '#6A45C9',
  criado_em timestamptz not null default now()
);

create table if not exists public.agente_execucoes (
  id uuid primary key default gen_random_uuid(),
  agente_id text not null references public.agentes(id) on delete cascade,
  cliente_id text,
  acao text not null,
  gatilho text not null default 'manual',
  entrada jsonb not null default '{}'::jsonb,
  saida jsonb,
  status text not null default 'executando' check (status in ('executando','concluida','erro','aguardando_aprovacao','cancelada')),
  custo_usd numeric not null default 0,
  tokens_entrada int not null default 0,
  tokens_saida int not null default 0,
  duracao_ms int,
  erro text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists exec_agente_idx on public.agente_execucoes (agente_id, criado_em desc);
create index if not exists exec_cliente_idx on public.agente_execucoes (cliente_id, criado_em desc);

create table if not exists public.aprovacoes (
  id uuid primary key default gen_random_uuid(),
  execucao_id uuid references public.agente_execucoes(id) on delete set null,
  agente_id text not null references public.agentes(id) on delete cascade,
  cliente_id text,
  tipo text not null,
  titulo text not null,
  resumo text,
  conteudo jsonb not null default '{}'::jsonb,
  checagens jsonb,
  status text not null default 'pendente' check (status in ('pendente','aprovado','ajuste','rejeitado')),
  prioridade text not null default 'normal' check (prioridade in ('alta','normal','baixa')),
  feedback text,
  decidido_por uuid,
  decidido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists aprov_status_idx on public.aprovacoes (status, criado_em desc);

create table if not exists public.marca_memoria (
  id uuid primary key default gen_random_uuid(),
  cliente_id text not null,
  categoria text not null check (categoria in ('posicionamento','publico','tom','oferta','regra','compliance','aprendizado','recusa')),
  texto text not null,
  fonte text not null default 'manual' check (fonte in ('briefing','analise','feedback','manual','resultado','agente')),
  ativo boolean not null default true,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists memoria_cliente_idx on public.marca_memoria (cliente_id);

create table if not exists public.automacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text not null default '',
  gatilho jsonb not null default '{}'::jsonb,
  passos jsonb not null default '[]'::jsonb,
  ativo boolean not null default false,
  ultima_execucao timestamptz,
  execucoes int not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.xp_eventos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null,
  pontos int not null check (pontos between -500 and 500),
  ref text,
  cliente_id text,
  criado_em timestamptz not null default now()
);
create index if not exists xp_user_idx on public.xp_eventos (user_id, criado_em desc);

alter table public.agentes enable row level security;
alter table public.agente_execucoes enable row level security;
alter table public.aprovacoes enable row level security;
alter table public.marca_memoria enable row level security;
alter table public.automacoes enable row level security;
alter table public.xp_eventos enable row level security;

create policy "equipe le agentes" on public.agentes for select to authenticated using (is_team());
create policy "admin altera agentes" on public.agentes for all to authenticated using (is_admin()) with check (is_admin());
create policy "equipe acessa" on public.agente_execucoes for all to authenticated using (is_team()) with check (is_team());
create policy "equipe acessa" on public.aprovacoes for all to authenticated using (is_team()) with check (is_team());
create policy "equipe acessa" on public.marca_memoria for all to authenticated using (is_team()) with check (is_team());
create policy "equipe le automacoes" on public.automacoes for select to authenticated using (is_team());
create policy "equipe altera automacoes" on public.automacoes for all to authenticated using (is_team()) with check (is_team());
create policy "equipe le xp" on public.xp_eventos for select to authenticated using (is_team());
create policy "cada um registra o proprio xp" on public.xp_eventos for insert to authenticated with check (is_team() and user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['agentes','agente_execucoes','aprovacoes','marca_memoria','automacoes','xp_eventos'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;
