# Spectra Workspace — instruções para o Claude Code

Plataforma interna da **Spectra – Aceleradora de Resultados** (agência de marketing de Socorro/SP).
Dono: Pedro Taniguchi (administrador). Sócia: Luana. A visão é uma **agência 100% agente**: os agentes de IA
fazem o trabalho; a equipe decide, ensina e mede.

Antes de qualquer tarefa grande, leia `docs/HANDOFF.md` (estado atual, decisões e próximos passos).

## Como falar com o Pedro
- **Sempre em português do Brasil**, inclusive mensagens de commit e textos da interface.
- Linguagem simples, sem jargão técnico desnecessário. Ele decide o produto; explique o impacto, não a implementação.
- Antes de algo caro de desfazer (mudar banco de produção, apagar dados, trocar hospedagem), mostre o plano e espere o "ok".

## Regras que não mudam
- **Nunca enviar para a `main` sem aprovação.** Trabalhe em ramos e PRs. A `main` é a versão oficial: cada envio a ela publica em aceleradoraspectra.com.br.
- **O banco do Supabase é de produção** (já tem a conta do Pedro). Mudanças de schema: nova migração em
  `supabase/migrations/AAAAMMDDHHMMSS_nome.sql`, mostrar ao Pedro, aplicar, e manter o arquivo no repositório.
- **Não criar contas de teste no Auth de produção.** O primeiro cadastro vira admin e os seguintes ficam
  "pendente"; contas de teste poluem a equipe.
- **Nunca gravar segredos no repositório.** A chave publicável do Supabase (`sb_publishable_…`) pode ficar no código;
  chaves de IA, `service_role` e senhas ficam só nos segredos do Supabase / Keychain do Mac.
- **A equipe pede tudo ao Diretor**, nunca a um especialista pelo nome. Botão novo que cria trabalho não cita agente.
- **Agentes nunca publicam nada para cliente sem passar pela fila de aprovação** e pelo Revisor de compliance.
- **Só o Espião pesquisa na internet**, e nunca com o briefing do cliente junto de páginas abertas (veja `verificar.mjs`).
- **Valores em dinheiro ficam só nas tabelas `fin_*`**, que só quem tem acesso ao Financeiro lê: nunca na ficha do cliente, na oportunidade, em pedido a agente ou neste repositório.
- **Nunca trocar para chave de API paga por conta própria** quando a cota da assinatura acabar: pausar e perguntar ao Pedro.
- Tabelas de documento têm `cliente_id` **gerado** a partir de `data->>'clienteId'`: nunca escreva `cliente_id` direto.
- Atualizações parciais de documento passam por `merge_doc` (lista fechada de tabelas na função; inclua a tabela nova lá).
- Toda tabela nova: RLS ligado com `is_team()` (ou `is_admin()` para configuração), índice em `cliente_id` e realtime se a tela precisar.
- Seja honesto na interface: função que ainda não existe aparece como "em breve" ou desativada, nunca simulada.

## Comandos
```bash
npm install
npm run dev          # http://localhost:5173
npm run typecheck    # tem que passar sem erro antes de qualquer commit
npm run build        # tsc + vite build → dist/
npx vite preview --port 4173 && python3 scripts/teste-telas.py   # abre todas as telas com dados simulados
python3 scripts/teste-modais.py                                    # abre os modais principais
python3 scripts/teste-post.py                                      # tela do post: publicação num lugar só, sem botão repetido, próximo post
python3 scripts/teste-aprovacoes.py                                # aprovação por etapa, do pedido à decisão
python3 scripts/teste-cliente.py                                   # aprovação única: vale a da equipe ou a do cliente no portal
node scripts/teste-capa.mjs && python3 scripts/teste-capa.py          # capa do Reels: quadros do vídeo, entrega, Aprovações, publicação e portal
python3 scripts/teste-material.py                                  # material do post, dia de gravação e logo separado da foto de perfil
node scripts/teste-banco-fotos.mjs && python3 scripts/teste-fotos.py   # fotos escolhidas no banco do cliente, um botão só de envio e pasta de cada post (o banco: scripts/teste-fotos-banco.mjs)
python3 scripts/teste-videos.py                                    # vídeos brutos no R2 simulado (precisa do wrangler dev; veja o topo do arquivo)
node scripts/teste-espiao.mjs && python3 scripts/teste-espiao.py    # Espião: regras das fontes, concorrentes, estudo e promessa
python3 scripts/teste-edicao.py && node scripts/teste-fala-repetida.mjs && node scripts/teste-estilos.mjs  # Editar vídeo: escolhas por vídeo, pedido, ajuste e fala repetida (o banco: scripts/teste-edicao.mjs)
python3 scripts/teste-jeito.py                                     # jeito de editar de cada cliente: guardar, abrir marcado, mudar só um vídeo
node scripts/teste-ganchos.mjs && python3 scripts/teste-ganchos.py      # três começos do Reels: opções do Redator, escolha em Aprovações e na tela do post
node scripts/teste-modelo.mjs && python3 scripts/teste-modelo.py        # peça aprovada vira modelo: marcar, trocar, o que cada agente recebe (o banco: scripts/teste-modelo-banco.mjs)
node scripts/teste-texto-arte.mjs && python3 scripts/teste-texto-arte.py  # corrigir só o texto da arte: troca, prévia, capa do Reels, volta para Aprovações
node scripts/teste-estilo-carrossel.mjs && python3 scripts/teste-estilo-carrossel.py  # estilo do carrossel: escolher no material, trocar no ajuste (exemplos da tela: scripts/fotos-estilos.py)
node scripts/teste-movimento.mjs && python3 scripts/teste-movimento.py  # carrossel com movimento: escolher, vídeo de cada tela, ligar e tirar, Instagram e Facebook (o banco: scripts/teste-movimento-banco.mjs)
python3 scripts/teste-diretor.py                                   # falar com o Diretor, responder, corrigir
python3 scripts/teste-andamento.py                                 # andamento dos pedidos: enviado, em produção, em Aprovações, falha, Mac desligado
python3 scripts/teste-tarefas-cliente.py                           # aba Tarefas do cliente: criar, concluir, permissões
python3 scripts/teste-crm-encerradas.py                            # CRM: ganhas e perdidas fora do funil, perder, reabrir, ganhar
python3 scripts/teste-briefing.py && python3 scripts/teste-etapas.py # briefing, visual e datas como etapas do Onboarding
python3 scripts/teste-trilha.py                                    # Onboarding em ordem: cada etapa libera a próxima; logo enviada ou criada; recolher as concluídas
node scripts/teste-perfil.mjs && python3 scripts/teste-perfil.py   # etapa 09: bio, destaques e projeção do Instagram
python3 scripts/teste-cerebro.py                                   # cérebro da marca: filtro, nova regra, pausar, remover
python3 scripts/teste-central.py                                   # Central criativa: criar, enviar, filtrar, editar, portal, excluir
python3 scripts/teste-redes.py                                     # Redes sociais: conectar, desconectar, números, relatório, perfis
python3 scripts/teste-diario.py                                    # Conteúdo diário: semana, dia, filtros, situações e meta
node scripts/teste-financeiro.mjs && python3 scripts/teste-financeiro.py  # Financeiro: contas, receitas, despesas, equipe, quem vê (o banco: scripts/teste-financeiro-banco.mjs)
python3 scripts/teste-arquivos.py                                  # Arquivos: pastas, busca, envio, mover, portal, excluir, captações
```
Os scripts de teste interceptam o Supabase (nada toca a produção) e salvam capturas em `/tmp/shots`.

## Mapa do código
- `src/App.tsx` — rotas e porteiro (carregando → login → pendente → app; `/p/:token` é o portal público).
- `src/lib/` — `supabase.ts` (cliente), `db.ts` (leitura/escrita de documentos + realtime), `types.ts` (todos os modelos),
  `auth.tsx` (sessão, perfil, recuperação de senha), `hooks.ts`, `agents.ts` (chama a função `agente` e aplica aprovações),
  `tasks.ts` (recorrência mensal), `metrics.ts` (onboarding e energia do cliente), `format.ts` (datas pt-BR/Brasília).
- `src/components/` — `Shell.tsx` (menu e topo), `ui.tsx` (componentes base), `Brand.tsx` (logos oficiais vetorizados),
  modais de oportunidade, cliente, post e tarefas.
- `src/pages/` — uma página por área; `client/` são as abas do cliente; `agents/` são central, automações, execuções, vídeo e designer.
- `src/styles/app.css` — tokens de design (tinta `#15131d`, papel `#f5f3ee`, violeta `#6a45c9`, âmbar `#f2b23a`; Inter + Space Grotesk).
- `supabase/functions/agente` — executa um agente (contexto do cliente + cérebro da marca → modelo → revisor → fila).
  `supabase/functions/ia` — função simples da v1.
- `supabase/migrations/` — schema completo; `supabase/seed.sql` — 10 agentes e 5 automações.
- `public/legacy/` — versão anterior (HTML único), servida em `/legacy`.
- `docs/inventario-v1.md` — mapa de todas as telas e botões do app original (referência para não perder funcionalidade).

## Hospedagem
Cloudflare Workers com arquivos estáticos (`wrangler.jsonc`, `public/_redirects`, `public/_headers`).
`worker/index.js` atende só `/api/videos`: vídeos brutos no R2 (bucket `spectra-videos`, 10 GB grátis, depois pago por GB).
Publica sozinho a cada envio ao ramo de produção configurado na Cloudflare. Detalhes em `docs/HANDOFF.md`.
