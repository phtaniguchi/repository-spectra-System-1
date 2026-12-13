-- Permissões por área: o que a tela Equipe e acessos já guarda em profiles.permissoes passa a valer no banco.
-- Áreas: arquivos, tarefas, clientes, crm, agentes. Níveis: "nenhum", "ver", "editar".
-- Admin, "acesso completo" e quem não tem permissões definidas (padrão de hoje) continuam com tudo.
-- Para desfazer: recriar em cada tabela a regra antiga "equipe acessa" (using/with check public.is_team()).

-- A pessoa tem acesso à área? (p_editar = precisa poder salvar)
create or replace function public.acesso(p_area text, p_editar boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles p
     where p.id = auth.uid()
       and (p.papel = 'admin'
         or (p.papel = 'equipe' and not p.suspenso and (
              p.permissoes is null
              or p.permissoes->>'completo' = 'sim'
              or p.permissoes->>p_area = 'editar'
              or (not p_editar and p.permissoes->>p_area = 'ver')))));
$$;

-- Admin ou acesso completo (valores, chave do Mac, propostas de habilidade).
create or replace function public.acesso_completo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles p
     where p.id = auth.uid()
       and (p.papel = 'admin'
         or (p.papel = 'equipe' and not p.suspenso and (p.permissoes is null or p.permissoes->>'completo' = 'sim'))));
$$;

-- Arquivos limitados a clientes específicos (vazio = todos).
create or replace function public.acesso_cliente_arquivos(p_cliente text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles p
     where p.id = auth.uid()
       and (p.papel = 'admin'
         or p.permissoes is null
         or p.permissoes->>'completo' = 'sim'
         or coalesce(p.permissoes->>'clientes_arquivos', '') = ''
         or p_cliente = any(string_to_array(p.permissoes->>'clientes_arquivos', ','))));
$$;

revoke all on function public.acesso(text, boolean), public.acesso_completo(), public.acesso_cliente_arquivos(text) from public, anon;
grant execute on function public.acesso(text, boolean), public.acesso_completo(), public.acesso_cliente_arquivos(text) to authenticated;

do $$
declare
  areas jsonb := '{
    "arquivos": ["arquivos","captacoes"],
    "tarefas":  ["tarefas","grupos_tarefa","pessoas"],
    "clientes": ["clientes","posts","post_conversa","criativo","briefings","mensagens","datas_estrategicas","kits_visuais","analises","marca_memoria","portal_acessos"],
    "crm":      ["oportunidades","atividades"],
    "agentes":  ["agente_execucoes","aprovacoes","demandas","pedidos_video","automacoes"]
  }';
  area text; t text; pol text; extra text; ler text;
begin
  for area in select jsonb_object_keys(areas) loop
    for t in select jsonb_array_elements_text(areas->area) loop
      for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy %I on public.%I', pol, t);
      end loop;
      extra := case when area = 'arquivos' then ' and public.acesso_cliente_arquivos(cliente_id)' else '' end;
      -- A lista de clientes (nomes) é lida por toda a equipe: Tarefas, Arquivos e outras telas dependem dela.
      ler := case when t = 'clientes' then 'public.is_team()' else format('public.acesso(%L, false)%s', area, extra) end;
      execute format('create policy "%s: ler" on public.%I for select to authenticated using (%s)', area, t, ler);
      execute format('create policy "%s: criar" on public.%I for insert to authenticated with check (public.acesso(%L, true)%s)', area, t, area, extra);
      execute format('create policy "%s: alterar" on public.%I for update to authenticated using (public.acesso(%L, true)%s) with check (public.acesso(%L, true)%s)', area, t, area, extra, area, extra);
      execute format('create policy "%s: apagar" on public.%I for delete to authenticated using (public.acesso(%L, true)%s)', area, t, area, extra);
    end loop;
  end loop;
end $$;

-- Propostas de habilidade: só admin e acesso completo leem (decidir continua só com o admin).
drop policy if exists "equipe le propostas" on public.propostas_habilidade;
create policy "completo le propostas" on public.propostas_habilidade for select to authenticated using (public.acesso_completo());
