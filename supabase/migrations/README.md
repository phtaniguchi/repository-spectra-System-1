Migrações já aplicadas no projeto Supabase "Spectra Workspace" (lqlnsbnafbccyesdaqhj), na ordem dos arquivos:

- `20261102030650_spectra_base.sql` — perfis da equipe, tabelas de documento, RLS, tempo real, portal do cliente e bucket "midias"
- `20261102030757_restringe_funcoes.sql` — permissões das funções internas
- `20261209221005_v2_operacao_docs.sql` — permissões/suspensão em perfis; tabelas tarefas, grupos_tarefa, pessoas, pedidos_video, datas_estrategicas, kits_visuais, analises, captacoes, notificacoes; merge_doc ampliado
- `20261209221007_v2_base_agente.sql` — agentes, agente_execucoes, aprovacoes, marca_memoria, automacoes, xp_eventos (RLS e tempo real)
- `20261210034457_v2_portal_canal.sql` — portal do cliente passa a enviar canal e veiculação

`../seed.sql` tem os 11 agentes e as 6 automações iniciais (todas desligadas), já inseridos em produção.

Nova mudança de schema = novo arquivo `AAAAMMDDHHMMSS_nome.sql` aqui, aplicado no projeto e versionado junto com o código.
