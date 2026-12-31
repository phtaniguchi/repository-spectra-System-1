# Handoff — Spectra Workspace v2

Atualizado em 10/12/2026 (Fase 1 dos especialistas). Este documento passa o trabalho entre conversas do Claude e do Claude Code.

## 1. Onde estamos

| Peça | Situação |
|---|---|
| Código | `main` é a versão oficial desde 13/12/2026 (PR #1 juntado). Trabalho novo: ramo + PR para a `main`. React 18 + TypeScript + Vite. |
| Site no ar | **https://aceleradoraspectra.com.br** (e `www.`) — Cloudflare Worker `spectra-workspace`, publica sozinho a cada envio à `main`. O endereço `spectra-workspace.spectra-pedro.workers.dev` continua valendo (links antigos do portal). |
| Banco | Supabase `lqlnsbnafbccyesdaqhj` ("Spectra Workspace", São Paulo, **plano gratuito**). Migrações em `supabase/migrations/` = o que está aplicado. |
| Autenticação | Site URL do Supabase = `https://aceleradoraspectra.com.br`; endereços de retorno permitidos: o domínio, `www.` e o `workers.dev`. E-mails saem de `nao-responda@aceleradoraspectra.com.br` (Resend). |
| IA | Segredo `OPENAI_API_KEY` cadastrado na função; **sem** `ANTHROPIC_API_KEY`, então a função `agente` usa `gpt-4o`. **Nenhum agente rodou com IA real ainda.** |
| Netlify | Site `spectra-workspace-app` com publicações **paradas** ("Stopped builds") desde 13/12/2026; fica com a versão antiga congelada. Pode ser apagado quando o Pedro quiser. |
| App antigo | Worker `aceleradoraspectra` (aceleradoraspectra.spectra-pedro.workers.dev), feito no ChatGPT, fora deste repositório. Era só teste do Pedro e da Luana. **Desligado** em 13/12/2026 (endereço fora do ar); código e dados guardados na Cloudflare, sem apagar. |
| Design | Canvas com as 21 telas do redesign, no Claude do Pedro (peça o link a ele). |

## 2. Decisões já tomadas
- Evoluir este repositório (não começar outro); React + TypeScript + Vite; entrega por ramo + PR.
- Hospedagem na **Cloudflare** (tudo num lugar só), não no Netlify.
- **Sem XP nem jogo** (pedido do Pedro em 21/12/2026: não ficou prático). Saíram pontos, níveis, conquistas, ranking, recompensas
  e a página "Sistema de jogo". Ficou o que mede o trabalho: energia do cliente, placar dos agentes e metas de conteúdo.
  A tabela `xp_eventos` e o ajuste `config/jogo` continuam no banco, sem uso; apagar só com o ok dele.
- Autonomia por ação de cada agente: **faz sozinho · faz e avisa · pede aprovação · só sugere**. O que vai para o
  cliente passa pelo Revisor de compliance.
- Ajuste explicado na fila de aprovação vira regra no **cérebro da marca** (`marca_memoria`), lido por todos os agentes.
- Logos oficiais em `src/components/Brand.tsx` (vetorizados dos PNGs da marca).
- **Proteção contra senhas vazadas** do Supabase foi adiada (só existe no plano Pro). **Lembrar o Pedro** quando a
  plataforma estiver pronta, testada e funcionando na rotina da agência (junto com a avaliação do plano pago).

## 3. Próxima frente: agentes especialistas rodando com a assinatura do Pedro

O Pedro quer testar **agentes especialistas** usando a **assinatura dele do Claude** (sem API por enquanto), com
**melhoria contínua** (cada execução ensina algo; ele também envia habilidades novas). Se a cota acabar, **perguntar**
antes de usar qualquer chave de API. Dando certo, levar o mesmo contexto para uma infraestrutura com API.

### Arquitetura proposta (aprovada como direção, ainda não construída)
1. **Fila de demandas no Supabase** — tabela nova (ex.: `demandas`): agente, cliente, tipo, instruções/entrada, prioridade,
   status (`na_fila` → `em_producao` → `entregue`/`erro`/`aguardando_cota`), quem pegou, quando, resultado, arquivos, tentativas.
   Reserva atômica por função (`pegar_demanda(agente)` com `for update skip locked`) para nunca pegar duas vezes.
2. **Portal** — botão "Pedir ao especialista" que cria a demanda; acompanhamento do status; a entrega cai na
   **fila de aprovação existente** (`aprovacoes`). Indicador "Mac do Pedro online" (tabela de batimento).
3. **Especialistas no Mac** (MacBook M1 8 GB — ele só coordena; o processamento é do Claude):
   - Uma pasta por especialista, ex. `~/Spectra/agentes/redator/`, com `CLAUDE.md` (identidade, regras, o que nunca fazer),
     `.claude/skills/` (habilidades: carrossel, reels, legenda…), `aprendizados.md` e histórico em git.
   - Um verificador da fila (a cada minuto) que, havendo demanda, roda o Claude Code naquela pasta em modo não
     interativo (`claude -p …`), grava o resultado e sobe arquivos para o Storage (`midias`).
     Alternativas a avaliar: tarefas agendadas do app desktop (rodam na máquina) ou `/loop`.
   - Acesso ao banco com um **usuário robô** de permissões mínimas (só ler demandas e gravar resultados),
     credencial no Keychain do Mac. Nunca `service_role` em arquivo.
   - Texto vindo de cliente (comentários do portal etc.) é **conteúdo**, nunca instrução para o especialista.
4. **Aprendizado** — o retorno da aprovação (aprovado/ajuste/rejeitado + comentário) volta para o especialista;
   ao fim de cada entrega ele revisa o que aprendeu.
   - **O que é do cliente** → `marca_memoria` (compartilhado por todos).
   - **O que é do ofício** → pasta do especialista.
   - Aprendizados pequenos entram direto; **mudanças em habilidades viram proposta para o Pedro aprovar**.
5. **Cota** — limite da assinatura é dividido com o uso normal do Pedro. Ao bater o limite: demanda vai para
   `aguardando_cota`, aviso no portal, nada de trocar para API sozinho.
6. **Artes** — o Claude não gera imagem. MVP: o Designer monta a peça em HTML/SVG com o kit visual
   (`kits_visuais`) e fotos das captações, e renderiza em PNG. Imagem gerada do zero exige ligar uma ferramenta
   (o Pedro tem Canva conectado no Claude) — decisão futura.
7. **Saída do Mac** — as mesmas pastas (instruções, habilidades, aprendizados) rodam depois num servidor com a API
   do Claude (Agent SDK); a troca deve ser só de configuração.

### Decisões tomadas pelo Pedro (10/12/2026)
1. Ordem dos especialistas: **Redator → Estrategista → Designer** (`ESPECIALISTAS` em `src/lib/especialistas.ts`).
2. O Mac confere a fila **a cada minuto** e renova o sinal a cada 2 min durante trabalho longo (desde o verificador 1.17.0). Sem sinal por 12 min = "Mac desligado" na interface.
3. Aprendizados pequenos entram sozinhos; **mudanças em habilidades viram proposta para o Pedro aprovar**.
4. Acesso do Mac por **chave secreta** (não por usuário robô no Auth): nenhuma conta nova no login de produção,
   mesmo modelo do link do portal. O banco guarda só o resumo (sha256); a chave aparece uma vez, gerada pelo
   administrador em Especialistas → "Chave do Mac", e fica no Keychain. Desativar a chave corta o Mac na hora.

### Fase 1 — feita e aplicada no banco (migração `20261211013609_v2_fila_especialistas.sql`)
- Tabelas `demandas` (fila), `especialistas_chaves` (só admin) e `especialistas_batimento` (sinal do Mac).
- Funções que o Mac chama com a chave (abertas para `anon`, a chave é a proteção):
  - `especialista_batimento(chave, info)` — `info.especialistas` = lista dos especialistas que o Mac roda;
    é isso que tira o "em breve" da interface.
  - `especialista_pegar(chave, agentes[])` — reserva a próxima demanda (`for update skip locked`, alta primeiro,
    ignora agente pausado) e devolve pedido + cliente + cérebro da marca + briefing. Demanda travada >45 min volta
    para a fila (3 tentativas → erro); `aguardando_cota` volta após 1 h.
  - `especialista_entregar(chave, demanda, conteudo, checagens, arquivos)` — cria execução + item **pendente** na
    `aprovacoes`. `conteudo` segue o formato `AgentOutput` (`titulo`, `resumo`, `resultado`, `posts`, `memorias`)
    para o `applyApproval` funcionar igual aos agentes da API.
  - `especialista_falhar(chave, demanda, 'cota'|'erro', texto)`.
- Portal: menu **Especialistas** (`/agentes/especialistas`), botão "Pedir ao especialista" no cliente, indicador
  "Mac do Pedro online/desligado" no topo, chave do Mac (admin). "Pedir ajuste" numa entrega do Mac cria nova
  demanda para o especialista (não chama a API).
- Arquivos (imagens) ainda não sobem pelo Mac: o Storage só aceita envio da equipe. Resolver na Fase 4 (Designer).

### Fase 2 — instalada no Mac do Pedro (pasta `especialistas/`)
- `especialistas/agentes/redator` (CLAUDE.md, habilidades legenda / roteiro-reels / carrossel, aprendizados.md)
  e `especialistas/agentes/revisor` (compliance de toda entrega).
- `especialistas/verificador/verificar.mjs`: sem dependências; launchd a cada minuto; batimento → pegar → Claude
  (`claude -p`, só leitura, sem `ANTHROPIC_API_KEY`) → Revisor → entregar. Fila vazia não chama o Claude.
  Cota: `especialista_falhar(..., 'cota')` e para a rodada. Até 3 pedidos por rodada.
- `especialistas/instalar.sh` copia para `~/Spectra` e liga o launchd (`com.spectra.especialistas`);
  `desinstalar.sh` desliga. Passo a passo em `especialistas/README.md`.
- Pendências do Pedro: instalar o Claude Code de linha de comando e fazer `/login` com a assinatura; gerar a chave
  no portal e guardar no Keychain (serviço `spectra-especialistas`, conta `mac`). Depois rodar `instalar.sh`.
- O Node do Mac do Pedro está em `~/.editor-video/node/bin/node`; o instalador grava o caminho do Node no launchd
  (se esse Node mudar de lugar, rode `instalar.sh` de novo).

### Fases
1. ~~Fila no banco + portal.~~ Feita.
2. ~~Primeiro especialista no Mac (Redator, só texto).~~ Feita; primeiros pedidos reais entregues em 11/12/2026.
3. ~~Ciclo de aprendizado~~ — aplicado em 11/12/2026 (migração `20261211031629_v2_aprendizado_especialistas.sql`, verificador 1.1.0):
   - Cada decisão da fila (aprovado/ajuste/rejeitado + comentário) volta ao especialista uma única vez
     (`especialista_retornos` / `especialista_retorno_feito`, coluna `demandas.retorno_em`). Aprovação sem comentário
     só é registrada, sem chamar o Claude. Ele tira 0–2 aprendizados do ofício e, se for o caso, propõe habilidade.
   - Propostas ficam em `propostas_habilidade` (equipe lê, só admin decide; máx. 5 pendentes por especialista).
     Tela em Especialistas → "Propostas de habilidade" (diferença linha a linha, Aprovar/Rejeitar). A aprovada é
     gravada no Mac na rodada seguinte (sem gastar cota), com commit no git da pasta.
   - Os últimos aprendizados de cada especialista vão no sinal do Mac (`info.aprendizados`) e aparecem no cartão.
   - O verificador 1.1.0 funciona também com o banco antigo (ignora as funções novas se não existirem).
4. ~~Estrategista e Designer~~ — no ar; primeira arte real gerada, enviada e aprovada em 12/12/2026:
   - **Parte A — Estrategista:** pasta `especialistas/agentes/estrategista` (habilidades calendario, briefing, analise,
     datas-comemorativas); verificador 1.2.0 liga `redator,estrategista`. Migração `…_v2_contexto_especialistas.sql`
     amplia `especialista_pegar` (cidade, WhatsApp, serviços, briefing completo, posts −30/+90 dias, datas futuras,
     última análise, kit visual e `hoje`). No portal, pedido ao Estrategista exige cliente.
   - **Parte B — Designer:** pasta `especialistas/agentes/designer` (habilidades html-da-arte, arte-estatica,
     carrossel-arte); verificador 1.3.0 confere o HTML (só fontes do Google e imagens do Storage), injeta CSP, gera o PNG
     com o Chromium do Playwright (`~/Library/Caches/ms-playwright/chromium_headless_shell-*`) ou o Chrome, e envia com
     `especialista_autorizar_envio` (token de 30 min, nome `esp-<token>-<n>.png`, regra de Storage `_envio_esp_ok`).
     Migração `…_v2_designer_especialista.sql`: tabela `especialistas_envios`, regra de envio, fotos do cliente no pedido
     e tarefa `criar_arte`. Portal: botão "Pedir arte ao Designer" no post; fila mostra as artes; aprovar → Arquivos
     ("A usar") + etapa Mídia do post. Observação: `--blink-settings=scriptEnabled=false` quebra o screenshot do
     headless shell; por isso a proteção é a CSP injetada.
4b. **Kit visual, análise e botões no Mac (13/12/2026, verificador 1.5.0):**
   - Designer faz `criar_kit_visual` (migração `20261213030718_v2_designer_kit_visual.sql`): arquivos da marca e
     referências (arquivo e link) são baixados para `.referencias/<demanda>` na pasta do Designer (links viram foto
     pelo navegador sem janela; rede local recusada) e apagados ao fim. Ao aprovar, preenche só os campos do kit.
   - Estrategista devolve `materiais` em `gerar_analise`; ao aprovar, preenchem os campos vazios do Onboarding.
   - `AgentButton` manda ao Mac tudo o que está em `TIPOS_MAC` (`rodaNoMac`). Novos especialistas: gerente
     (planejar_semana), financeiro (preparar_cobranca), editor_video (preparar_pedido), analista
     (analisar_resultados); Estrategista ganhou `extrair_memoria`. Só atendimento e tráfego seguem pela IA paga.
   - Pedido do Redator feito de dentro de um post (`post_id`) atualiza o mesmo post ao aprovar.
4c. **Agente Diretor (21/12/2026, verificador 1.7.0, migração `20261222000500_v2_agente_diretor.sql`):**
   - "Falar com o Diretor" (topo das telas, menos no CRM e dentro de um cliente; post e a barra de conversa do Quartel-general, `DirectorBar.tsx`) cria demanda `diretor/distribuir` em texto livre. No Mac,
     ele roda antes dos outros: `diretor_contexto` → Claude → `diretor_distribuir` (o banco confere tudo e cria as partes, com
     `origem_id` e `motivo`). Pode perguntar (`aguardando_resposta`) e registrar observações (`registrar_observacao`, na fila).
   - Botões com um só responsável possível e os ajustes de etapa seguem por regra (`pedirAoEspecialista`), sem gastar cota.
   - Passagens automáticas (gatilhos no banco): 4 textos aprovados e sem fotos → escolha no banco do cliente; com fotos e sem mídia → arte (menos Reels); tema aprovado sem textos →
     Redator; briefing respondido → regras da marca e, se não houver, análise. Pausar o Diretor desliga as passagens.
   - **Anexos (verificador 1.8.0, migração `20261222020000_v2_anexos_diretor.sql`):** a barra do Quartel-general aceita até 5 arquivos por pedido
     (`src/lib/anexos.ts`; 50 MB cada, limite do plano grátis do Supabase). Ficam em `entrada.anexos` e `diretor_distribuir` copia para cada parte.
     O Mac baixa imagens e PDFs para o especialista abrir; vídeo e áudio ele só conhece pelo nome. O Editor ainda **não edita**: prepara o pedido
     e, ao aprovar, material e direção entram em Editor de vídeos (`pedidos_video`). Ligar a edição de verdade no Mac é o próximo passo.
   - Ordem para pôr no ar: migração → `instalar.sh` no Mac → site.
4d. **Andamento dos pedidos (`src/lib/andamento.ts`, `PedidosAndamento.tsx`):** aviso no canto de todas as telas com os pedidos de quem está
   usando, lido de `demandas` (Enviado → Em produção → Em Aprovações). Só gira quando algo anda de verdade: Mac desligado, limite da assinatura e agente em
   pausa aparecem parados, com o motivo. O sinal do Mac só sai no começo da rodada, então `useMacs` também conta como ligado o Mac com trabalho em
   produção há menos de 45 min.
4e. **Capa do Reels (`criar_capa`, verificador 1.16.0, migração `20261224190000_v2_capa_do_reels.sql`, `src/lib/capa.ts`):** quando o vídeo editado entra
   num Reels do feed, o gatilho `diretor_passa_capa` pede a capa ao Designer. O Mac tira 8 quadros com o ffmpeg do editor de vídeo e a capa usa um deles
   (`{{quadro-N}}`), logo e frase curta. Ela chega em Aprovações na etapa Mídia, junto do vídeo, e fica em `etapas.midia.capa` (`capaId` = o mesmo id).
   - Trocar o vídeo descarta a capa e pede outra. Com a capa a caminho, o Reels não é publicado nem aprovado pelo cliente; "Seguir sem capa" libera.
   - Posts que já tinham vídeo antes da migração não ganham capa sozinhos: botão "Criar capa" no post.
   - Logo com fundo sólido não vai sobre a cena: a capa usa o @ até o kit ter um logo transparente.
   - Instagram: `cover_url`. Facebook: miniatura enviada depois do vídeo, **ainda não comprovada num post real**; se falhar, o post sai sem ela.
   - Ordem para pôr no ar: `instalar.sh` no Mac → migração → função `meta-publicar` → site.
5. Preparar migração para API.

## 4. O que falta para a plataforma ficar 100% usável (prioridade)

> **Ordem combinada com o Pedro (13/12/2026):** (a) ~~religar no Mac os botões que ainda usam a IA paga~~ feito;
> (b) ~~permissões por área~~ feito (migração `20261213042506_v2_permissoes_por_area.sql`, funções `acesso`, `acesso_completo`, `acesso_cliente_arquivos`; portal em `src/lib/acesso.ts`); (c) ~~agendador no servidor~~ feito; (d) ~~e-mail próprio~~ ligado. **Depois, lembrar o Pedro** de fazer:
> "para crescer" (Meta, atendimento/comercial, Fase 5), a virada oficial (item 8) e os menores (item 7).

1. **Testar os agentes de verdade** com 1–2 clientes reais e calibrar prompts e autonomia.
2. ~~**Agendador no servidor**~~ feito (migração `20261213044152_v2_agendador_automacoes.sql`): `pg_cron` roda
   `rodar_automacoes_agendadas()` a cada 5 min (horário de Brasília; agenda estruturada `frequencia/dia/diaSemana/hora`;
   cada ocorrência dispara uma vez, só até 30 min depois). Todo passo vira demanda para o Mac (nunca API paga);
   o próximo passo nasce quando o anterior é entregue (gatilho em `demandas`), com `resultado_do_passo_anterior`.
   "Executar agora" = `automacao_executar`; CRM = `automacoes_evento`; ajuste no portal = gatilho em `post_conversa`.
   Passos de agentes fora do Mac (Atendimento) são pulados. Todas as automações seguem desligadas até o Pedro ligar.
3. **Conexão com a Meta** (Instagram/Facebook) — **parte 1 (conectar) feita em 13/12/2026**, testada com a conta do Pedro
   (página Agência Spectra + @spectra_aceleradora conectadas). Modelo igual ao do PodePostar: cada cliente conecta
   a própria conta (nem todos estão no portfólio da Spectra).
   - App da Meta **Spectra Workspace** (ID 4236329296656936, portfólio "Agência Spectra"), em **modo de desenvolvimento**:
     só funciona com contas que têm papel no app até a Meta aprovar (App Review + verificação da empresa com CNPJ).
     Retorno do login: `https://lqlnsbnafbccyesdaqhj.supabase.co/functions/v1/meta-oauth`. Políticas em
     `/privacidade`, `/termos`, `/exclusao-de-dados` (arquivos em `public/`, no ar quando chegarem à `main`).
   - Segredos da função: `META_APP_ID`, `META_APP_SECRET` (o Pedro cola; nunca no repositório).
   - Fluxo: aba Redes → Via Facebook → login da Meta → função `meta-oauth` troca o código por chaves de longa duração
     → janela "Escolha as contas" (um login traz as páginas de todos os clientes que a pessoa administra; marca-se só
     as deste cliente, o resto é descartado). Link público `/conectar/<token do portal>` para o próprio cliente conectar.
   - Banco (migração `20261213231108_v2_conexao_meta`): `meta_conexoes` e `meta_historico` (a equipe lê),
     `meta_tokens` e `meta_oauth_estados` (ninguém lê pela tela; só o servidor).
   - **Via Instagram (sem página)**: em breve. Apps novos da Meta não têm mais o login próprio do Instagram; precisa
     do "login unificado" (configuração do Login do Facebook para Empresas). A função já tem o código antigo do
     Instagram, que precisa ser adaptado.
   - **Parte 2 (métricas) feita em 14/12/2026**: função `meta-metricas` (só lê, `verify_jwt` desligado; confere quem
     chamou) lê todo dia às 6h de Brasília (cron `spectra-metricas-meta`, 9h UTC, via `pg_net` com a senha
     `meta_metricas_cron` guardada no Vault). Primeira leitura de cada conta busca 30 dias; depois só os dias que faltam
     (ontem é sempre relido). Tabelas `meta_metricas_diarias` e `meta_publicacoes` (migração `v2_metricas_meta`).
     Aba Redes: quadro "Como as redes estão indo" + botão "Atualizar números". O Analista recebe `cliente.metricas`
     (função `meta_resumo`) no contexto do Mac; a habilidade `relatorio-resultados` nunca inventa número.
     Primeira leitura (14/12): @spectra_aceleradora com 30 dias e 5 posts; página do Facebook com os números do dia,
     mas a **lista de posts da página** pede a permissão `pages_read_user_content` (incluir no pedido de análise
     à Meta). Até lá a tela mostra "posts ainda não liberados pela Meta" e o resto segue normal.
   - **Parte 3 (publicar) ligada em 21/12/2026** (migração `20261221223413_v2_publicar_meta.sql`,
     função `meta-publicar` com `verify_jwt` desligado, verificador 1.6.0). Primeiro envio real em 21/12/2026,
     no Instagram da Spectra (post de teste, já apagado). Falta comprovar que o público vê o que sai por aqui.
     - Caminho: post com as 5 etapas aprovadas → botão "Publicar nas redes" ou o menu do post ("Programação automática" / "Publicar agora") (`publicacao_pedir`) → o Revisor (`qa`, no Mac)
       confere a legenda e as imagens finais → fila de aprovação ("Aprovar e publicar") → `meta_envios` agendado → o cron
       `spectra-publicar-meta` olha a cada minuto e chama a função, com a mesma senha das métricas.
     - A versão revisada fica congelada (`assinatura`); se o post mudar, a publicação é cancelada. A equipe não escreve em
       `meta_envios`: só pelas funções. O mesmo post não vai duas vezes para a mesma conta.
     - **Prazo de 15 minutos** (migração `20261224170449_v2_prazo_15_minutos.sql`): post programado só sai até 15 minutos depois do
       horário marcado (`meta_envios.limite`). Passou disso, `_envios_vencer` cancela, avisa em Notificações e o post volta a
       "Não programado". "Publicar agora" não tem prazo.
     - Situação `conferir` = a Meta não confirmou se saiu; olhar na conta antes de repetir. Nunca repetir sozinho.
     - Formatos: imagem, carrossel (até 10), Reels e story (só Instagram). O portal converte as imagens para JPEG (exigência do Instagram).
     - App em modo de desenvolvimento: segundo a Meta, posts criados assim podem aparecer só para quem tem papel no app.
   - Próximas partes: stories no Facebook; pedido de análise à Meta (o Pedro inicia a verificação da empresa).
4. ~~**E-mail próprio (SMTP)**~~ — ligado em 13/12/2026: domínio `aceleradoraspectra.com.br` (Registro.br, DNS na
   Cloudflare), Resend verificado (região São Paulo), SMTP do Supabase com remetente
   `nao-responda@aceleradoraspectra.com.br`, limite de 30 e-mails/hora e os 5 modelos de `supabase/templates/`
   colados no painel. Passo a passo em `docs/email-proprio.md`. Testado em 13/12/2026: o "Esqueci minha senha" chegou com remetente, visual e link certos.
5. ~~**Permissões por área**~~ — feito em 13/12/2026: valem no banco (RLS por área) e no portal (menu, aviso de só
   visualizar, tela sem acesso). A mensalidade saiu da ficha do cliente, que toda a equipe lê (31/12/2026, veja "Financeiro" na seção 5).
6. **Atendimento e comercial** — WhatsApp/DMs para o agente de atendimento; captura de leads no CRM. O agente SDR foi retirado
   (21/12/2026): o Pedro faz a venda pessoalmente. O CRM continua. Não propor automação de venda.
7. **Menores** — Designer "em breve"; fila do editor de vídeo não ligada ao Mac.
8. ~~**Virada oficial**~~ — feita em 13/12/2026: domínio `aceleradoraspectra.com.br` no site, PR #1 na `main`,
   Cloudflare publicando da `main`, Netlify parado, worker antigo desligado. Sobra: avaliar o plano pago do Supabase
   (no gratuito o projeto **pausa após ~7 dias sem uso** e não tem backup automático) e então ligar a proteção contra
   senhas vazadas.

## 5. Coisas que vale saber
- **Aprovação por etapa** (pedido do Pedro em 21/12/2026): aprovar, pedir ajuste e recusar acontecem só na aba Aprovações
  (`src/pages/Approvals.tsx` + `src/components/AprovarPost.tsx`). A tela do post só mostra a situação e tem "Enviar para aprovação".
  - `src/lib/fila.ts` junta as entregas dos agentes (`aprovacoes`) e as etapas enviadas pela equipe em um cartão por post.
    As decisões por etapa ficam em `aprovacoes.conteudo.decisoes`; a entrega fecha quando não sobra etapa aberta.
  - Post novo proposto por agente só entra no calendário na primeira decisão. Mudar uma etapa aprovada manda ela de volta para a fila.
  - **Calendário chega completo** (pedido do Pedro em 26/12/2026, verificador 1.18.0): no pedido `gerar_calendario`, o Mac chama o Estrategista (plano), o Redator
    (roteiro e legenda, até 4 posts por vez, `escreverCalendario`) e o Revisor, e só entrega quando todos os posts têm os dois textos. O que já ficou pronto é guardado em
    `~/Spectra/rascunhos` e a próxima rodada continua dali se a cota acabar. Teste: `scripts/teste-calendario.mjs`.
    A passagem do banco (`_diretor_passa_post`, migração `20261224040000_v2_calendario_chama_redator.sql`) continua para posts que tenham só o tema aprovado.
    Reels sem roteiro escrito não entra na lista de gravação.
  - **Uma aprovação só** (decisão do Pedro em 22/12/2026, migração `20261222032750_v2_aprovacao_unica.sql`, que substitui as regras de `20261222031148`): vale a da
    equipe ou a do cliente, a que vier primeiro, e atualiza para os dois. O post completo e com mídia que a equipe mandou para aprovação aparece no
    portal; a aprovação do cliente aprova as 5 etapas do próprio post. Entrega de agente que ainda não entrou no post fica só com a equipe.
    `post_cliente` guarda o que o cliente respondeu (`src/lib/cliente.ts`). "Pedir ajuste" devolve as etapas marcadas para Aprovações com o recado,
    e o portal mostra "a equipe está ajustando" até a versão nova. Teste: `scripts/teste-cliente.py`.
- **Fluxo automático, etapa 1 de 5** (22/12/2026). Também entrou:
  - A foto de perfil é trocada só em Editar cliente. O logo do kit visual não mexe nela (o Pedro testou o contrário e pediu para voltar, 22/12/2026).
  - **Material do post**: na etapa Mídia, arquivos com `arquivos.data.postId`. Também aparecem em Arquivos (pasta "A usar").
  - **Material antes da arte** (24/12/2026, decisão do Pedro; migração `20261224060000_v2_material_antes_da_arte.sql`, verificador 1.15.0): aprovar os textos não
    pede mais a arte. A equipe escolhe, envia e confirma as fotos dentro de cada post, sem exceção (`posts.data.material`, `src/lib/material.ts`). Conteúdo → Material lista os
    posts que esperam. O Designer recebe só as fotos daquele post. O Pedro não quis envio em lote com sugestão do agente: quem escolhe é a equipe. Teste: `scripts/teste-material-arte.py`.
  - **Quatro estilos de Reels** (31/12/2026, pedido do Pedro; verificador 1.32.0, sem migração). Limpa e Tela dividida refeitas; Camadas (palavra, foto ou desenho atrás da pessoa) e
    Explicação animada (a câmera anda por um mapa de desenhos) novas. Peças `camada` e `mapa` em `pecas-edicao.mjs`; cenas em `cenas-edicao.mjs` e `desenhos-edicao.mjs`. Em parede clara
    a letra vai escura. Os quadros da tela de escolha mostram trechos de verdade, sem som: ficam em Arquivos, pasta "Exemplos de Reels", um arquivo com o nome de cada estilo. Trocar o
    exemplo é enviar outro com o mesmo nome; sem arquivo, aparece o desenho. Teste: `scripts/teste-estilos.mjs` e `scripts/teste-edicao.py` (`EXEMPLO=arquivo.webm` confere o vídeo).
  - **Um botão só e fotos do banco** (31/12/2026, pedido do Pedro; migração `20261231230000_v2_fotos_do_banco.sql`, verificador 1.31.0). Substitui, para fotos, a regra de 24/12 acima.
    Envio: `src/lib/envio.ts` decide sozinho onde guardar (vídeo de post e vídeo acima de 50 MB → R2; o resto → Storage) e reduz JPEG e HEIC para 2160 px, menos em Marca, Contratos, Onboarding e Usados.
    Pasta de cada post em Arquivos: calculada (`pastasDosPosts`), aparece quando o roteiro do Reels é aprovado ("Falta o vídeo") ou quando o post recebe o primeiro arquivo. Aberta, mostra roteiro, direção e o envio.
    Fotos: carrossel ou estático com textos aprovados e fotos no banco (`_banco_de_fotos`) gera `designer/escolher_fotos`, um pedido por cliente com vários posts. O Mac (`verificador/banco-fotos.mjs`)
    vê cada foto uma vez e guarda em `arquivos.data.olhar`; a escolha lê só texto. Achou: `posts.data.material` com `agente` (o motivo) e a arte segue. Não achou: `posts.data.escolha.falta`, e o post espera.
    A equipe pode escolher antes, ou trocar em Aprovações → Pedir ajuste → "Trocar as fotos". Vídeo de Reels continua sendo enviado no post certo.
    Ordem para pôr no ar: `instalar.sh` no Mac → migração → site. Testes: `teste-fotos.py`, `teste-banco-fotos.mjs` e `teste-fotos-banco.mjs`.
  - **Bruto e pronto no post** (24/12/2026): a etapa Mídia tem "Material bruto" (o que foi gravado) e "Material pronto" (o que vai para as redes). A arte entregue
    pelo Designer já aparece no post e no calendário antes da aprovação (`comEntregaDeMidia`), mas só entra nele quando é aprovada. Vídeo editado acima de 50 MB sobe
    para o R2 e entra na mídia sozinho ao terminar, com o id `r2-…` (`blobUrl`); até 300 MB no feed e 100 MB em stories, limites do Instagram. Migração
    `20261224070000_v2_video_pronto_grande.sql` e função `meta-publicar`. Teste: `scripts/teste-pronto.py`.
  - **Pasta do post em Arquivos** (24/12/2026, pedido do Pedro): com a mídia aprovada, o bruto sai do post e aparece em Arquivos na pasta "Título · dd/mm/aaaa".
    A pasta é calculada (`comPastaDoPost`), nada é copiado nem apagado: muda com o nome e a data do post, e o bruto volta ao post se a mídia voltar para ajuste.
    Mover à mão grava `pastaFixa`. Essas pastas ficam numa seção própria, que recolhe, abaixo das pastas comuns.
  - **Dia de gravação**: Conteúdo → Gravação lista os Reels com roteiro aprovado e sem vídeo. O verificador (1.9.0) cria uma pasta por vídeo em
    `~/Spectra/Gravações/<cliente>/`, com `Roteiro.txt`, e conta os vídeos de cada uma no batimento (`info.gravacoes`). Nunca apaga nem move nada.
    A pasta do Mac só aparece na tela quando já tem vídeo dentro. Teste: `scripts/teste-material.py`.
  - **Vídeos brutos na plataforma** (Pedro escolheu o Cloudflare R2 em 22/12/2026, ciente do custo acima de 10 GB): enviados no Material do post e no
    Dia de gravação, até 10 GB cada, em pedaços de 8 MB e com retomada (`src/lib/videos.ts`, `worker/index.js`). O registro fica em `arquivos` com
    `videoId` (não `assetId`). Enviar e apagar exige `acesso('arquivos', true)`; ver é por endereço impossível de adivinhar. Arquivos mostra o
    espaço usado. O Editor de vídeo ainda não usa esses arquivos (etapa 5). Teste: `scripts/teste-videos.py`.
  - **Etapa 2: Espião** (22/12/2026, migração `20261222050000_v2_espiao.sql`). Briefing respondido → `espiao/sugerir_concorrentes` → a equipe confirma até três
    em Aprovações → `espiao/estudar_concorrentes` → `estrategista/gerar_analise`, com oferta e três promessas. A equipe escolhe uma promessa ao aprovar; ela e a
    oferta entram no cérebro da marca (a versão nova pausa a anterior). O estudo é interno, sem aprovação própria: passa pelo Revisor e, com alerta, a análise não começa sozinha.
    - Dados: um documento por cliente em `analises`, id `<cliente>-concorrentes`. Passagens no gatilho `diretor_passa_concorrentes`. Espião pausado = caminho antigo.
    - Só o Espião usa a internet (verificador 1.11.0). A busca de concorrentes lê o briefing mas não abre páginas; o estudo abre páginas mas não recebe o briefing;
      os anúncios rodam à parte, só com o conector da Meta. Todo link é conferido com o que apareceu na pesquisa; sem fonte, vira "não encontrado".
    - Sem o @, ou com um @ que a Meta não encontra, o Espião procura o perfil na pesquisa antes de estudar e avisa a equipe. O @ se corrige em Aprovações e no Onboarding ("Corrigir Instagram"), que refaz o estudo.
    - Instagram: função `meta-concorrentes` (Business Discovery, só contas profissionais; confere a chave do Mac). Anúncios: `ads_library_search` do conector
      da Meta na conta do Claude do Pedro; se o conector sair, o estudo segue com aviso.
    - **Melhores conteúdos do nicho** (pedido do Pedro, 23/12/2026): no mesmo estudo, o Espião acha até 8 perfis de referência do ramo, a função lê os últimos 50 posts
      e `melhoresPosts` separa os que passaram de 1,5x a mediana do próprio perfil. A IA só explica; os números vêm da Meta. Fica em `estudo.conteudos`, aparece no
      Onboarding e o Estrategista usa no calendário. Busca por hashtag exigiria a análise do aplicativo pela Meta (Instagram Public Content Access).
    - A automação "Calendário do mês seguinte" ganhou a revisão dos concorrentes antes do calendário (continua desligada).
    - Testes: `scripts/teste-espiao.mjs` (regras) e `scripts/teste-espiao.py` (telas).
  - **Briefing dentro do Onboarding** (23/12/2026): deixou de ser aba e virou a seção da etapa 03 (`#briefing`), recolhida quando já há respostas. O endereço antigo `/briefing` leva até ela. Teste: `scripts/teste-briefing.py`.
  - **Visual e Datas dentro do Onboarding** (23/12/2026): hoje etapas 06 (`#visual`) e 07 (`#datas`), recolhidas ao abrir; o calendário é a etapa 08. Endereços antigos levam até elas. O abrir, recolher e rolar é comum às três (`src/lib/etapa.ts`). Teste: `scripts/teste-etapas.py`.
  - **Tarefas dentro do cliente** (23/12/2026): aba `/clientes/:id/tarefas` (`ClientTasks.tsx`, reaproveita `Tasks.tsx`), no lugar do botão do topo. Segue a permissão da área Tarefas.
    A aba Mensagens internas saiu; as mensagens antigas continuam na tabela `mensagens`, que ainda guarda as notas internas dos posts. Teste: `scripts/teste-tarefas-cliente.py`.
  - **Ganhas e perdidas no CRM** (23/12/2026): no Kanban, abaixo das etapas, duas áreas separadas por uma linha "Fora do funil" (seis mais recentes de cada; o resto em Lista).
    Perdida pode ser reaberta; ganha não volta às etapas pelo quadro, porque ganhar de novo criaria outro cliente. Teste: `scripts/teste-crm-encerradas.py`.
  - **Pesquisa e estratégia numa etapa só** (23/12/2026, verificador 1.12.0). A etapa 04 tem três partes ligadas: pesquisa (`Concorrentes.tsx`), análise e arquivo único.
    - O arquivo é montado pelo app em `src/lib/estrategia.ts` (pesquisa inteira + análise), sem passar pela IA de novo. Ao aprovar, a pesquisa é guardada na versão (`pesquisa`, `pesquisaEm`); versão antiga usa a pesquisa atual. Baixa em HTML, que abre no navegador e imprime em PDF.
    - Posts dos concorrentes que mais deram certo: `postsDosConcorrentes` escolhe os 5 com mais curtidas e comentários entre os até 50 lidos de cada um; ficam em `estudo.concorrentes[].posts`. A IA só explica. "Vezes o normal" só aparece com 6+ posts e mediana de 5+.
    - O Espião também traz `estudo.mercado` e `estudo.tendencias`, sempre com fonte. `estudo.conteudos` ficou só com as referências do nicho.
    - `extrairJson` lê do primeiro { ao último }: um bloco de código dentro de um texto da resposta derrubava a análise ("resposta fora do formato").
  - **Visual das etapas 03 a 06** (23/12/2026). Cabeçalho e títulos de quadro em `src/components/Etapa.tsx`; a cor de cada etapa vem de `data-etapa` no `app.css`. Recolhida, a etapa mostra um resumo do que está salvo. A pesquisa da etapa 04 ficou em abas (visão geral, posts, nicho, concorrentes). Só aparência: dados e pedidos não mudaram.
  - **Visual da aba Aprovações** (23/12/2026). Resumo no topo com atalhos para os três grupos; cor e ícone por tipo de entrega em `TIPO` (`Approvals.tsx`), com `data-tom` no `app.css`. O cartão do post mostra a data sobre a capa e as cinco etapas em trilho. Só aparência: decisões, filtros e dados não mudaram.
  - **Visual da aba Conteúdo** (23/12/2026). Topo com o mês, as cinco situações (também são o filtro) e o avanço do mês; cor por situação em `data-sit` no `app.css`. O cartão do post mostra a arte, a data e as cinco etapas em barrinhas; os nomes delas aparecem ao passar o mouse. Só aparência: dados, filtros e a trava do primeiro calendário não mudaram.
  - **Visual da Central criativa** (23/12/2026). Cor por tipo em `data-tipo` no `app.css`; os seis tipos no topo criam, os botões do mural filtram. Os cartões se encaixam em colunas conforme a largura. Só aparência: dados e o que cada botão faz não mudaram. Teste: `scripts/teste-central.py`.
  - **Visual da aba Tarefas** (23/12/2026). Topo com o mês, os quatro prazos (também são o filtro) e o avanço do mês; cada tarefa é uma linha com o dia, a situação e os anexos. Cor por prazo em `data-prazo`, por situação em `data-st` e pela cor do grupo em `--g`, no `app.css`. Tocar no dia troca a data das pontuais. Vale também para `/tarefas`, que usa o mesmo `Tasks.tsx`. Só aparência: dados e regras não mudaram. Teste: `scripts/teste-tarefas-cliente.py`.
  - **Janela da tarefa** (26/12/2026). `TaskModal` tem o conteúdo à esquerda e, à direita, status, prazo, responsáveis, cliente e grupo (`tj-*` no `app.css`). Numa tarefa nova, "O que foi entregue" começa recolhido. O botão "Editar base / recorrência" saiu: os campos ficam sempre visíveis, e a mensal explica o que vale para todos os meses. A aba Histórico só guarda a criação e os recados da equipe; não registra mudança de status, data ou responsável. Dados e regras não mudaram.
  - **Caixas de seleção** (26/12/2026). `select.sel` tem desenho próprio no `app.css`, porque o padrão do Safari ignora a altura mínima e deixava as caixas com metade do tamanho. Vale para todas as telas. Para trocar a cor de uma caixa, use `background-color`; `background` apaga a seta.
  - **Visual da aba Redes sociais** (23/12/2026). Contas conectadas e formas de conectar no topo; depois os números de cada conta, os relatórios do Analista e os perfis da marca. Cor por rede em `data-rede` no `app.css`; ícones das redes em `RedeIcone.tsx`. No gráfico, o dia sob o mouse aparece no título. Só aparência: conexões, pedidos e dados não mudaram; o texto que dizia que a publicação automática ainda ia chegar foi corrigido. Teste: `scripts/teste-redes.py`.
  - **Visual da aba Arquivos** (23/12/2026). Pastas coloridas no topo, arquivos em cartões com prévia e captações com brutos e editados lado a lado. Cor por pasta em `data-pasta`, por tipo de arquivo em `data-arq` e por situação da captação em `data-cap`, no `app.css`. A aba do cliente e o menu Arquivos abrem a mesma tela (`Files.tsx`). Só aparência: envio, limites, pastas e arquivos salvos não mudaram. Teste: `scripts/teste-arquivos.py`.
  - **Visual do Conteúdo diário** (23/12/2026). Semana de todos os clientes em sete colunas (uma embaixo da outra em telas menores), com a capa e o cliente em cada cartão e as situações como filtro no topo. Reaproveita os cartões (`.semana-post`) e as cores (`data-sit`) da aba Conteúdo; o que é só daqui começa com `cd-` no `app.css`. A meta da semana agora conta sempre a semana inteira (antes mudava ao abrir um dia ou filtrar por situação). Teste: `scripts/teste-diario.py`.
  - **Onboarding em ordem** (23/12/2026): são 9 etapas (a da logo e a do perfil entraram em 24/12/2026) e cada uma só abre quando as anteriores terminam (`trilhaOnboarding` em `src/lib/metrics.ts`). O que já foi salvo fora de ordem continua acessível.
    Conclui com: 02 uma tarefa, 03 respostas do briefing, 04 estratégia aprovada, 05 logo definida, 06 cores e fontes, 07 uma data, 08 um conteúdo no calendário, 09 perfil montado. O botão "Gerar calendário com IA" segue a mesma ordem; pedidos ao Diretor e o "Novo conteúdo" manual não são bloqueados.
    Etapas concluídas, partes prontas da etapa 04 e cartões da trilha podem ser recolhidos. A energia do cliente continua contando só as etapas 01 a 04. Teste: `scripts/teste-trilha.py`.
  - **Logo antes da identidade** (24/12/2026, verificador 1.13.0): etapa 05 (`#logo`, `src/pages/client/Logo.tsx`). Enviar a logo que o cliente já tem conclui na hora.
    Sem logo, o pedido `criar_logo` vai ao Designer (habilidade `logo`): três opções em PNG transparente, a equipe escolhe uma em Aprovações e registra o ok do cliente no Onboarding
    (`logoOrigem` e `logoConfirmada` no kit). O arquivo da logo só muda na etapa 05: salvar a identidade nunca mexe nele. Quem já tinha identidade pronta sem arquivo de logo fica com a 05 pendente e nada trava.
    Migração `20261224030000_v2_criar_logo.sql` (libera o tipo para o Diretor). Testes: `teste-trilha.py` e `teste-material.py`.
  - **Estruturação do perfil** (24/12/2026, verificador 1.14.0): etapa 09 (`#perfil`, `src/pages/client/Perfil.tsx`), depois do calendário, por decisão do Pedro. Um pedido só (`designer`/`estruturar_perfil`):
    no Mac, `montarPerfil` chama o Redator (habilidade `perfil-do-instagram`: bio até 150 caracteres, 3 a 5 destaques, seis ideias), o Designer (`projecao-do-perfil`: capas 9:16 e seis posts 4:5) e o Revisor.
    **Não passa por Aprovações**: é interno e aparece direto na etapa, com as observações do Revisor. Os seis posts são fictícios e nunca entram em `posts`. Mora em `analises`, id `<cliente>-perfil`
    (`perfil: true`, `atual`, `anterior`): quem lê `analises` precisa pular `perfil === true` (nos materiais, `perfil` é um texto), como já pula `materiais` e `concorrencia`.
    Fotos: as do cliente têm preferência; faltando, o verificador busca fotos CC0 no Openverse com até três termos genéricos em inglês (`termosDeFoto` barra nome e cidade do cliente). Sem conta, o limite é de cerca
    de 10 buscas por dia (uns três perfis); acima disso o feed sai com formas e cores do kit. Migração `20261224050000_v2_estruturar_perfil.sql`. A etapa abre sozinha mesmo concluída, para o resultado não ficar escondido. Testes: `teste-perfil.mjs` e `teste-perfil.py`.
  - **Três começos por Reels** (30/12/2026): o Redator manda três `ganchos` e o roteiro a partir da cena 2; `montarGanchos` (`verificador/ganchos.mjs`) põe o primeiro no alto do roteiro, num bloco `GANCHO (0–3 s)`.
    A equipe troca em Aprovações ou na tela do post (`EscolherGancho.tsx`, `src/lib/ganchos.ts`); sem escolha, vale a sugestão. As opções ficam em `etapas.roteiro.ganchos`, e a escolhida é a que está no texto: pasta de gravação,
    portal e Editor leem só o roteiro. Trocar depois de aprovado devolve o roteiro para Aprovações. Sem migração. Testes: `teste-ganchos.mjs` e `teste-ganchos.py`.
  - **Peça aprovada vira modelo** (30/12/2026, verificador 1.27.0, migração `20261230200000_v2_peca_modelo.sql`): num post aprovado, "Usar como modelo" (`ModeloPost.tsx`, `src/lib/modelo.ts`)
    grava `posts.data.modelo` (`em`, `nota`). Vale um por cliente e por tipo (Estático, Carrossel, Reels, Stories); marcar outro desmarca o anterior, e modelo em ajuste não vale.
    `especialista_pegar` manda os modelos na hora em que o pedido começa, então serve para Diretor, passagens automáticas e calendário. `verificador/modelos.mjs` escolhe o do tipo certo:
    o Redator lê os textos, o Estrategista a direção, e o Designer a imagem e a página que gerou a arte, sem as fotos dela. A edição do vídeo não muda: segue o jeito de editar do cliente.
    A entrega guarda `conteudo.modelos`, e Aprovações mostra de que modelo saiu. Ordem para pôr no ar: `instalar.sh` no Mac → migração → site.
    Testes: `teste-modelo.mjs`, `teste-modelo.py` e `teste-modelo-banco.mjs`.
  - **Corrigir o texto da arte sem refazer tudo** (31/12/2026, verificador 1.28.0, sem migração): "Corrigir texto" ao lado de "Pedir ajuste" em Aprovações, na tela do post e na capa do Reels
    (`CorrigirTexto.tsx`, `src/lib/textoArte.ts`). A pessoa muda as palavras vendo a arte na hora. O pedido é um `criar_arte`/`criar_capa` com `entrada.correcao`: o Mac troca as palavras na página
    guardada (`verificador/textos-arte.mjs`, o mesmo arquivo usado pelo site), tira a foto de novo e não chama o Designer. Só o Revisor de compliance usa a cota. A entrega volta para Aprovações com
    o antes e depois (`conteudo.correcao`) e a arte entra na mesma posição. Arte já aprovada volta para "Ajuste" até ser aprovada de novo; post publicado ou programado não aceita correção.
    Só vale para arte feita pelo Designer (a que tem página guardada); arquivo enviado pela equipe não tem o botão.
    Ordem para pôr no ar: `instalar.sh` no Mac → site. Ao contrário não serve: um verificador antigo leria a correção como pedido de arte nova.
    Testes: `teste-texto-arte.mjs` e `teste-texto-arte.py`.
  - **Estilos de carrossel** (31/12/2026, verificador 1.29.0, sem migração): seis montagens (Revista, Cartaz, Foto inteira, Caminho, Dois lados, Recortes), sempre com cores, letras e fotos do cliente.
    A equipe escolhe ao confirmar as fotos do post (`EscolherEstilo.tsx`) e o estilo vai em `posts.data.material.estilo`, que o banco já leva inteiro no pedido. "Automático" segue o modelo do cliente; sem modelo, o Designer
    decide, olhando a sugestão que o Redator deixa no fim da direção (`Estilo do carrossel: …`). Estilo escolhido vale mais que o modelo. Em Aprovações, "Pedir ajuste" → "Trocar o estilo" refaz a arte (`entrada.estilo`).
    A lista única é `verificador/estilos-carrossel.json`; a montagem de cada um é uma página na habilidade `estilos-de-carrossel` do Designer. Estilo novo = item na lista + página + linha na habilidade e na direção de arte do
    Redator + `scripts/fotos-estilos.py --site` (gera as miniaturas; fotos de exemplo CC0). A entrega guarda `conteudo.estilo`.
    Ordem para pôr no ar: `instalar.sh` no Mac → site. Testes: `teste-estilo-carrossel.mjs` e `teste-estilo-carrossel.py`.
  - **Carrossel com movimento** (31/12/2026, verificador 1.30.0, migração `20261231200000_v2_carrossel_com_movimento.sql`): ao confirmar as fotos, a equipe escolhe "Parado" (padrão) ou "Com movimento" (`posts.data.material.movimento`).
    A arte é a mesma: depois da revisão, o Mac anima cada tela (`verificador/movimento-carrossel.js`, posto por fora na página já travada) e grava um MP4 de 5 s com som gerado por nós (`movimento.mjs`; nada de arquivo de terceiros).
    O item de mídia continua sendo a imagem e ganha o campo `video`. O fim do vídeo é comparado com a arte; a tela que não der certo fica parada e a entrega avisa (`conteudo.movimento`).
    Em Aprovações, "Pôr movimento" e "Deixar parado" trocam sem refazer a arte (`mudarMovimento`, pelo caminho da correção de texto). O Instagram recebe os vídeos; o Facebook, que só aceita imagens em carrossel, a versão parada.
    Ordem para pôr no ar: migração → `instalar.sh` no Mac → site. Testes: `teste-movimento.mjs`, `teste-movimento.py` e `teste-movimento-banco.mjs`.
  - Falta: 3) onboarding dispara identidade e calendário; 4) publicação sem clique depois do ok; 5) edição de vídeo no Mac.
  - A aprovação das etapas pela equipe vale nas telas (o banco não impede outra forma); a do cliente é gravada pelo servidor. Teste: `scripts/teste-aprovacoes.py`.
- **Financeiro** (31/12/2026, migração `20261231233000_v2_financeiro.sql`): `/financeiro`, com Receitas, Despesas e Por cliente (`src/pages/Finance.tsx`, `src/components/FinanceModals.tsx`). Substitui "Margem por cliente".
  - As cobranças e despesas do mês são **calculadas** dos cadastros (`src/lib/financeiro.ts`); só o que foi pago ou ajustado fica gravado (`fin_baixas`, um registro por item e mês).
  - Valores só em tabelas `fin_*`. Quem vê: `fin_ver()`; quem lança: `fin_lancar()` (o admin sempre; outros pelo botão "Só você vê"). Gatilhos tiram valores da ficha do cliente e da oportunidade; os do CRM vão para `fin_crm`.
    Pedido a agente também não leva valor.
  - A equipe recebe por projeto, todo mês, enquanto o cliente está ativo. O banco anota em `clientes.data.foraDe` quando ele saiu e voltou; o mês da saída e o da volta contam, e os meses antigos não mudam.
  - A cobrança abre o WhatsApp com a mensagem pronta; nada é enviado sozinho. A automação "Cobrança mensal" fica desligada.
  - Ordem para pôr no ar: migração → site. Não mexe no Mac. Os gastos reais entram direto no banco, nunca por arquivo daqui.
  - Testes: `teste-financeiro.mjs`, `teste-financeiro.py` e `teste-financeiro-banco.mjs`.
- **Este repositório é público.** Não coloque aqui dados de clientes, e-mails, contas ou segredos.
- A função `agente` aceita `ANTHROPIC_API_KEY` (preferida) ou `OPENAI_API_KEY`; modelo em `IA_MODELO` /
  `IA_MODELO_OPENAI`; custo estimado por `IA_PRECO_ENTRADA`/`IA_PRECO_SAIDA` (US$/milhão de tokens, padrão 3/15).
  A coluna `agentes.modelo` diz `claude-sonnet-5-5`, mas hoje quem responde é o `gpt-4o` (só há chave da OpenAI).
- A pasta local do Pedro tem `:` no nome; os atalhos do npm (`npm run typecheck`) falham. Use
  `node node_modules/typescript/bin/tsc -b --noEmit` e `node node_modules/vite/bin/vite.js build`.
- Recuperação de senha: "Esqueci minha senha" → e-mail → volta ao site com `type=recovery` → tela "Crie sua senha nova".
- Cuidado conhecido: não chamar o Supabase dentro do callback de `onAuthStateChange` (trava); já tratado em `auth.tsx`.
- Canais de realtime precisam de nome único por montagem (já tratado no `Shell.tsx`), senão o app quebra.
- Avisos de segurança do Supabase restantes são esperados: `portal_dados`/`portal_responder` são públicas de propósito
  (protegidas pelo token do link); `is_team`/`is_admin` só devolvem verdadeiro/falso.
