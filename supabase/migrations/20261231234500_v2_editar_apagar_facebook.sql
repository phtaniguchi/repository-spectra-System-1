-- Editar e apagar, pela plataforma, um post do Facebook que saiu por ela.
-- Quem age é sempre uma pessoa, pela função meta-post. A tabela meta_envios continua sem escrita direta das telas.
alter table public.meta_envios add column if not exists editado_em timestamptz, add column if not exists editado_por uuid,
  add column if not exists apagado_em timestamptz, add column if not exists apagado_por uuid;

-- Pode mexer? Devolve quem está pedindo. Vale para a equipe com escrita em clientes e, no cliente fictício, para a demonstração.
create or replace function public.publicacao_mexer(p_envio uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare e public.meta_envios;
begin
  select * into e from public.meta_envios where id = p_envio;
  if e.id is null or auth.uid() is null or not public._meta_pode(e.cliente_id, null) then raise exception 'sem_permissao'; end if;
  if e.rede <> 'facebook' then raise exception 'o Instagram só deixa editar ou apagar pelo aplicativo'; end if;
  if e.status <> 'publicado' or e.midia_id is null then raise exception 'este post não está publicado'; end if;
  return auth.uid();
end $$;

-- Registra o que o Facebook já confirmou. Apagado conta como cancelado: o post pode ser publicado de novo.
create or replace function public._publicacao_mexida(p_envio uuid, p_texto text, p_por uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.meta_envios;
begin
  select * into e from public.meta_envios where id = p_envio for update;
  if p_texto is not null then
    update public.meta_envios set legenda = p_texto, editado_em = now(), editado_por = p_por, atualizado_em = now() where id = e.id;
    update public.meta_publicacoes set legenda = p_texto where conexao_id = e.conexao_id and midia_id = e.midia_id;
    return;
  end if;
  update public.meta_envios set status = 'cancelado', link = null, erro = 'Apagado do Facebook pela plataforma.', apagado_em = now(), apagado_por = p_por, atualizado_em = now() where id = e.id;
  delete from public.meta_publicacoes where conexao_id = e.conexao_id and midia_id = e.midia_id;
  if not exists (select 1 from public.meta_envios where post_id = e.post_id and status <> 'cancelado') then
    update public.posts set data = data || '{"publicacao":"Não programado"}'::jsonb, atualizado_em = now() where id = e.post_id;
  end if;
end $$;
revoke all on function public.publicacao_mexer(uuid) from public, anon;
grant execute on function public.publicacao_mexer(uuid) to authenticated;
revoke all on function public._publicacao_mexida(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public._publicacao_mexida(uuid, text, uuid) to service_role;
