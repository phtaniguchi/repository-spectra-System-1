# Inventário — Spectra Workspace (aceleradoraspectra.spectra-pedro.workers.dev)

## Global
- Login /entrar: e-mail, senha, botão Entrar, link "Tenho um convite"
- Cadastro /cadastro (Ativar conta): e-mail, código do convite, senha (mín. 12), "Definir senha e entrar", "Voltar ao login"
- Header: botão Abrir menu, breadcrumb "Workspace / <página>", status "Atualizando…", botão Atualizar indicadores
- Sidebar: logo Spectra Workspace, "Nosso espaço de criação / NOSSO WORKSPACE"
  - Início (/), CRM & oportunidades (/crm), Clientes (/clients), Arquivos (/files), Conteúdo diário (/content), Tarefas & rotina (/tasks) [badge: 9 atualizações não lidas], Editor de vídeos (/agents/video), Designer (/agents/design), Equipe e acessos (/equipe)
  - Rodapé: "Stay inspired, never stop creating." / "Espaço da Spectra — Ideias que viram resultados"

## Início (/)
- Hero: "SPECTRA / CENTRO DE COMANDO", "Grandes ideias. Próximos movimentos.", CTA "Vamos fazer acontecer" → /tasks, "STAY INSPIRED. NEVER STOP CREATING."
- "SEU DIA, COM DIREÇÃO — Visão da operação." + data e fuso (Brasília)
- Filtro Tarefas: Toda a equipe / Minhas tarefas
- 4 KPIs clicáveis: tarefas a fazer (→ /tasks?view=overview; atrasadas · para hoje), contatos para ativar (→ #home-contacts; retornos hoje/atrasados), conteúdos para revisar (→ #home-content; em aprovação/ajuste no mês), clientes ativos (→ /clients; com recorrência)
- Card "FOCO NAS ENTREGAS — Prioridades da rotina" (link abrir → /tasks): lista tarefa, cliente · status, data; rodapé "Pendências anteriores + competência atual · N entregas concluídas no mês"
- Card "SEU PRÓXIMO CONTATO — Conversas que movem" (→ /crm): estado vazio; rodapé "Oportunidades ativas e abertas · N retornos futuros"
- Card "PULSO COMERCIAL — O caminho das oportunidades" (→ /crm): valor negociado em aberto, previsão de receita, gráfico por etapa (Lead novo, Contato iniciado, Diagnóstico, Proposta enviada, Negociação)
- Card "CONTEÚDO DO MÊS — Criação em movimento" (→ /clients): mês, filtro Todos/Feed/Stories, total de conteúdos, status Rascunho/Em aprovação/Ajuste/Aprovado/Publicados manualmente, anel de % publicados ("dados das redes ainda não conectados")
- Card "PRÓXIMOS CONTEÚDOS DO MÊS — No radar da criação" (→ /clients): lista ou estado vazio
- Rodapé: "Feito para conectar ideias e resultados. SPECTRA WORKSPACE"

## Sidebar (variações observadas)
- Grupo "COMERCIAL" no topo da lista em /crm; itens "Inteligência" e "Automações" aparecem como rótulos sem link (módulos futuros)
- Badges numéricos nos itens (CRM 0, Tarefas 1 / "9 atualizações não lidas")
- Botão de rodapé "PT · Espaço da Spectra · <contexto do módulo>" → abre painel de ajuda do módulo + link "Sair da conta" (/signout-with-chatgpt)
- Header: breadcrumb "Workspace / Comercial", status de sync "Tudo sincronizado", selo "PT"

## CRM & oportunidades (/crm)
- Cabeçalho: "CONEXÕES QUE MOVEM A SPECTRA — CRM & oportunidades." + botões Histórico, Nova oportunidade
- Resumo (4 cards): Oportunidades abertas (em movimento), Potencial em negociação (R$), Parcerias conquistadas (ganhas), botão "Próximos passos de hoje" (contatos de hoje e pendências → aplica filtro "Pendências até hoje")
- "Seu funil, em movimento (N)": botões Atualizar CRM, Exportar
- Visualização: Kanban | Lista | Próximos passos
- Busca "Buscar oportunidade…", botão Filtros (contador), abas Em aberto / Ganhas / Perdidas / Todas (com contagem)
- Painel de filtros: Serviço (Todos, Conteúdo orgânico, Tráfego pago, Serviços comerciais, Estruturação de perfil, Kit de marca, Outros), Tipo de contrato (Recorrente e pontual / Recorrente / Pontual), Origem, Responsável, Status do cadastro (Todos/Ativo/Inativo), Limpar filtros
- Ordenar por: Mais recentes, Maior valor, Próximo contato, Nome (A–Z)
- Kanban: colunas Lead novo, Contato iniciado, Diagnóstico, Proposta enviada, Negociação — cada uma com contagem, soma R$, botão "+" (Nova oportunidade em <etapa>), card vazio com microcopy ("Toda conexão começa aqui." / "Hora de abrir a conversa." / "Entenda o próximo desafio." / "Mostre o que podemos criar." / "Mais perto de um novo sim.") e "Adicionar oportunidade"
- Rodapé: "Arraste os cards entre as etapas ou use 'Mover para'." + "N de N oportunidades"
- Lista: contador "N oportunidades encontradas · <filtro ativo>", Limpar seleção, colunas Oportunidade / Etapa / Valor negociado / Serviços / Próximo passo / Responsável; vazio com botão Nova oportunidade; "Clique em uma oportunidade para abrir o cadastro."
- Próximos passos: lista de ações agendadas; vazio "Nenhum próximo passo agendado" + botão Ver oportunidades
- Histórico (drawer): "Histórico do CRM — últimas 300 movimentações" (criações, alterações, exclusões); Fechar
- Ajuda do módulo: 4 passos (Cadastre a oportunidade, Conecte a presença digital, Registre o combinado, Movimente a conversa) + nota sobre ganha/perdida

### Modal "Nova oportunidade" (CRM / NOVA CONEXÃO) — 3 abas: 01 Básico (A conexão), 02 Redes (A presença), 03 Contratos (O combinado, contador)
- Básico / "Vamos nos conhecer": Nome da oportunidade*, @ da principal rede social, Segmento/nicho, Status do cadastro (Ativo/Inativo), WhatsApp (+ checkbox Número internacional), E-mail, Estado/cidade, Origem (Indicação, Instagram, WhatsApp, Site, Prospecção ativa, Evento/networking, Cliente atual, Outro)
- "A conversa em movimento": Estágio do funil (Lead novo, Contato iniciado, Diagnóstico, Proposta enviada, Negociação, Ganha, Perdida), Responsável, Valor negociado (R$), Data do próximo passo, Qual é o próximo passo?, Serviços de interesse (chips: Conteúdo orgânico, Tráfego pago, Serviços comerciais, Estruturação de perfil, Kit de marca, Outros), Notas internas
- Redes / "Onde a marca acontece": Instagram, TikTok, YouTube, Facebook, LinkedIn
- Contratos / "O combinado, bem organizado": estado vazio + "Adicionar primeiro contrato"; cada contrato é acordeão (Contrato N · tipo · R$/periodicidade · status) com Remover; campos: Título, Status (Ativo/Pendente/Encerrado/Cancelado), Tipo (Serviço recorrente / Projeto pontual), Data de início, Data de término (opcional), Arquivo do contrato (link Drive), Serviços contratados (chips), Escopo, Valor por cobrança (ou "Valor da parcela" no pontual), Quantidade de cobranças (0 = indeterminado / 1 = único), Periodicidade (Mensal/Trimestral/Semestral/Anual/Única), Forma de pagamento (PIX/Boleto/Transferência/Cartão/Dinheiro/Outro), Primeira cobrança em; "Adicionar outro contrato"; nota "Cobranças e lançamentos financeiros ainda não são gerados."
- Rodapé: Cancelar, Salvar oportunidade; X Fechar cadastro
- Cards de oportunidade têm ação "Mover para" (não visível por não haver dados)

## Clientes (/clients)
- Cabeçalho: "CADA MARCA, UM UNIVERSO — Clientes." + botões Lixeira (contador), Novo cliente
- Contador "N marcas, infinitas possibilidades." + nota "Uma oportunidade ganha no CRM já chega por aqui com seus serviços e contratos."
- Busca "Buscar por nome, @ ou segmento…", filtro Status (Todos/Ativo/Pausado/Encerrado), filtro Tipo de contratação (Todos/Recorrente/Pontual/Misto)
- Card de cliente: avatar (foto ou iniciais na cor do cliente), botões Editar foto / Editar cor / Editar <cliente>, selo tipo (Recorrente), nome, status (Ativo), segmento, @, serviço, contadores de conteúdo (Rascunhos, Ajustes, Em aprovação, Aprovados), link "Abrir espaço do cliente"
- Lista de clientes (nomes reais omitidos neste documento)
- Lixeira de clientes ("AS HISTÓRIAS PODEM CONTINUAR"): lista de clientes excluídos com botão Restaurar
- Modal Novo cliente ("UMA MARCA, SEU PRÓPRIO UNIVERSO"): prévia do avatar, "A foto pode ser enviada depois", Nome*, Segmento, @ principal, Status (Ativo/Pausado/Encerrado), Tipo (Recorrente/Pontual/Misto), Cor do espaço (color picker + hex + 8 cores sugeridas), Serviços do cliente (chips), WhatsApp, E-mail, Pasta do cliente no Drive; Cancelar / Salvar cliente
- Modal Editar espaço do cliente: igual + Trocar foto + Excluir cliente
- Editar foto: abre seletor de arquivo

## Espaço do cliente (/clients/:id)
- Breadcrumb Workspace / Clientes / <Cliente>; link "Todos os clientes"
- Cabeçalho: avatar, "ESPAÇO DE CRIAÇÃO / RECORRENTE", nome, segmento, status; ações: Tarefas (→ /tasks/:clientId), Portal do cliente, Editar cliente, Excluir cliente
- Abas: Onboarding, Briefing, Visual, Datas estratégicas, Central criativa, Conteúdo, Entregas, Arquivos, Redes sociais, Mensagens internas (contador)

### Aba Onboarding ("ESTRATÉGIA ANTES DA EXECUÇÃO")
- Progresso "N de 4 etapas concluídas" + % (anel)
- Etapas: 01 Espaço do cliente (Ver cadastro), 02 Escopo nas tarefas (Abrir tarefas), 03 Briefing e contexto (Abrir briefing), 04 Público, mercado e posicionamento (Preparar análise) — status Concluída/Em andamento
- Etapa 04 "Análise de público, mercado e tendências": bloco "Já vem do projeto" (Cliente, Nicho, Serviços, Escopo, Editar no briefing, Consultar briefing e contexto — texto expansível); campos: Perfil atual (Instagram do cliente, Situação do perfil, upload prints do perfil), Campanhas de tráfego (situação + prints), Resultados atuais (opcional; métricas + prints), Complementos (observações e referências); limites (até 8 prints, 5MB/arquivo, 20MB total); "Materiais salvos"; botões Salvar materiais, Gerar arquivo da análise (OpenAI, gera PDF com identidade Spectra)
- "REFINAR A ESTRATÉGIA — Solicitar alterações na análise": Versão a revisar (select), Alterações desejadas, Gerar nova versão com alterações
- "DOCUMENTOS DO PROJETO — Análises geradas": item com data, aviso "Versão anterior: materiais ou briefing foram alterados", Aprovar para os calendários, Abrir, Baixar PDF
- "FASES CRIATIVAS DO ONBOARDING": Etapa 05 Identidade e padrão visual (Abrir Visual), 06 Primeiro calendário de conteúdo (Em breve), 07 Estruturação de perfil (Em breve)

### Aba Briefing ("ANTES DE CRIAR, ENTENDER")
- Salvar briefing; Nicho/segmento; Contexto do projeto; "Gerar briefing com IA" (considera nicho, serviços e escopos)
- 01 As perguntas (roteiro do kickoff): textarea editável + Copiar perguntas do briefing
- 02 A história por trás da marca: Respostas do briefing (colar respostas/transcrição)
- Nota: briefing é interno; cliente só vê o que for liberado no portal

### Aba Visual ("DA ESTRATÉGIA À EXPRESSÃO")
- Ações: Baixar guia, Dados do kit (JSON), Salvar kit
- "CRIAR E REFINAR": Feedback/direcionamento para a IA + Gerar sistema visual (exige análise aprovada no Onboarding; usa créditos OpenAI)
- Sub-abas: Direção, Cores, Tipografia, Logo e elementos, Composição, Usos incorretos, Propostas da IA
  - Direção: Contexto visual (Como vamos trabalhar a marca: Criar do zero / Evoluir / Preservar; Referências e preferências; O que manter; O que evitar; upload de referência); Essência e voz (Essência, Personalidade, Posicionamento, Tom de voz, Exemplos usar/evitar)
  - Cores: Adicionar cor (HEX + proporção), distribuição %, aviso de contraste 4,5:1, Hierarquia/combinações/fundos
  - Tipografia: Adicionar família, Escala/entrelinha/pesos/hierarquia
  - Logo e elementos: Enviar/substituir logo, selecionar arquivo do cliente, Conceito, Versões permitidas, Área de proteção, Tamanho mínimo, Gerar/revisar logo (PNG); Elementos gráficos e padrões, Fotografia/luz/tratamento, Adicionar elemento, Gerar/revisar elementos
  - Composição: Grade/margens/respiro, Alinhamento, Quebras de linha/títulos, Modelos de aplicação (feed, stories…)
  - Usos incorretos: 8 regras editáveis (Remover regra), Adicionar regra, Observações e validações pendentes
  - Propostas da IA: lista de propostas (sistema visual, logo, elementos) para aplicar

### Aba Datas estratégicas
- Ano + Buscar datas (feriados e oportunidades editoriais do nicho via IA); lista de datas salvas / vazio

### Aba Central criativa ("UM BOM INSIGHT MERECE UM LUGAR — Bora criar para <cliente>?")
- Criar: Ideia, Referência, Documento, Moodboard, Mural, Upload
- "Seu mural de possibilidades (N)": busca por ideias/tags, filtro tipo (Ideia/Referência/Documento/Moodboard/Mural); vazio "Tudo começa com uma ideia" + Adicionar ideia

### Aba Conteúdo (calendário editorial)
- Navegação: Mês anterior, select Mês, select Ano (2024–2042), Próximo mês, Hoje
- Chips de status com contagem (Rascunho, Em aprovação, Ajuste, Aprovado) e canal (Feed N, Stories N)
- Gerar calendário com IA, Novo conteúdo
- Filtros: formato (Estático/Carrossel/Reels), rede (Instagram, Facebook, TikTok, LinkedIn, YouTube Shorts, X, Pinterest), tag; busca tema/roteiro; Exportar calendário
- Visualizações: Semanal (semanas com "Adicionar conteúdo à semana N" e slot vazio "Uma ideia cabe aqui"), Mensal (grade DOM–SÁB, "+" por dia), Feed (grade tipo perfil do Instagram com status), Em lote (checkbox selecionar todos/individual, "N selecionado(s)", Alterar status em lote)
- Card de conteúdo: data · hora, tema, formato, rede (+N)
- Rodapé: "N conteúdo(s) · canal · mês ano · Horários em Brasília GMT−3"
- Modal Gerar calendário com IA ("IA + CONTEXTO DA MARCA"): requer análise aprovada; Início/Fim do período, Canal (Feed/Stories), Quantidade, Direcionamento do período; Cancelar / Gerar conteúdos

### Modal de conteúdo ("<CLIENTE> / FEED — Novo conteúdo." / nome do post)
- Topo: formato (Estático) · status geral, data, horário, botão "Formato e redes" (painel lateral: Canal Feed/Stories; Formato Estático/Carrossel/Reels; Redes checkboxes; nota publicação automática depende de conexão; Abrir redes sociais)
- Etapas (cada uma com status de aprovação Rascunho/Em aprovação/Ajuste/Aprovado): 01 Tema (tema*, 3 links de referência + Adicionar referência, Tags), 02 Roteiro (editor Markdown com negrito/itálico, Copiar script, contador de caracteres), 03 Direção (direção de gravação e fotografia + direção de edição, Copiar), 04 Mídia (Mídias do conteúdo N, Capa geral, upload arrastar — imagens 25MB/vídeos 100MB, escolher da biblioteca do cliente), 05 Legenda (editor, Copiar caption, contador)
- Publicação do conteúdo: Não programado / Programação manual / Programação automática / Publicar agora / Publicado
- Ações: Enviar todas as etapas para aprovação, Aprovar todas as etapas, Mensagens internas do post (painel: notas internas, não aparecem no portal; Nova mensagem + Enviar; só após salvar), Replicar conteúdo (painel: escolher clientes, Copiar também as mídias, Replicar (N); copia como rascunho), Excluir conteúdo (post salvo), Próxima etapa, Salvar conteúdo, Próximo conteúdo; Fechar janela

### Central criativa — modal "Uma nova possibilidade." (CENTRAL CRIATIVA)
- Título, Tipo (Ideia/Referência/Documento/Moodboard/Mural — pré-selecionado pelo botão), Tags, Ideia/observações/conteúdo, Link da referência/documento, checkbox "Liberar no portal do cliente"; Cancelar / Salvar ideia
- Upload: envia arquivo direto para a central

### Aba Entregas
- "Entregas das tarefas": agrupado por tarefa (ex.: "criação de identidade visual") com arquivos entregues (download)

### Aba Arquivos
- Leva para /files?clientId=<id> (biblioteca global filtrada pelo cliente)

### Aba Redes sociais
- "META BUSINESS — Integrações": Instagram (Sem conta vinculada → Via Instagram / Via Facebook), Facebook (página vinculada + Gerenciar)
- "META INSIGHTS — Métricas e relatórios": Período (7/14/28 dias completos), Gerar relatório, lista de relatórios (compartilháveis no portal)
- "ONDE A MARCA ENCONTRA O MUNDO — Redes sociais.": Salvar perfis; Instagram, Facebook, TikTok, YouTube, LinkedIn (link ou @, "Perfil cadastrado manualmente"); nota perfil cadastrado ≠ publicação conectada

### Aba Mensagens internas ("EQUIPE SPECTRA — Mensagens do projeto.")
- Selo "Somente equipe"; mensagens com autor, data/hora, texto; Nova mensagem interna + Enviar mensagem

### Modal Portal do cliente ("Um link. Só o universo deste cliente.")
- Explica o que o cliente vê (conteúdos em aprovação/ajuste/aprovados, arquivos e ideias liberados) e o que não vê (CRM, contratos, briefing, rascunhos, mensagens internas)
- Link individual (campo), Copiar link, Visualizar portal (spectra-portal-preview…), Gerar novo link, Desativar acesso

## Portal do Cliente (spectra-portal-preview… — acesso por link)
- Cabeçalho: SPECTRA PORTAL DO CLIENTE "Seu espaço, sua marca."; avatar, "VAMOS CRIAR BOAS HISTÓRIAS", nome, segmento · @
- Abas: Calendário de conteúdo, Ideias & referências, Relatórios, Arquivos da marca
- Calendário ("DA IDEIA À CONEXÃO — O próximo capítulo da sua marca."): Mês anterior/Próximo, select mês, select ano, Feed/Stories; abrir conteúdo para ver detalhes; vazio "Novas histórias estão a caminho."
- Ideias & referências ("Um mural de possibilidades."), Relatórios ("Relatórios de métricas"), Arquivos da marca ("Materiais que a equipe liberou para visualizar e baixar") — com estados vazios
- (Fluxo de aprovação pelo cliente: conteúdos em aprovação/ajuste/aprovado ficam visíveis — detalhe não exibido por falta de dados)

## Arquivos (/files, /files?clientId=)
- "CENTRAL DE ARQUIVOS — Arquivos.": select Cliente (estado inicial "Escolha um cliente para começar")
- Abas por cliente: Captações | Material finalizado
- Captações ("CAPTAÇÕES DA MARCA — Pastas de captação"): organizar material bruto e enviar editados para revisão; Nova pasta (modal: Nome da pasta, Cancelar/Salvar); vazio
- Material finalizado ("Arquivos de <cliente>."): link Pasta no Drive, Nova pasta, Enviar arquivos; pastas com contagem (A usar, Novos arquivos, Usados, Marca, Contratos, Onboarding); "Todos os arquivos"; Buscar arquivo; Selecionar itens exibidos (barra: N itens selecionados, Excluir selecionados, Limpar seleção)
- Linha de arquivo: checkbox, miniatura/tipo (PDF), nome, tamanho, data, select Mover para pasta, checkbox Liberado no portal, Renomear, Baixar, Excluir
- Nota: destino do envio (Novos arquivos), limites 25MB imagens/docs, 100MB vídeos MP4/MOV/WEBM

## Conteúdo diário (/content) — visão consolidada de todos os clientes
- "Conteúdo diário — Calendário de Feed e Stories de todos os clientes da Spectra."
- Visualização: Dia | Semana (URL ?date=&view=)
- Navegação: anterior/próximo (dia ou semana), intervalo exibido, Hoje
- Filtros: cliente, tipo (Feed e Stories/Feed/Stories), status (Rascunho/Em aprovação/Ajuste/Aprovado/Publicado)
- Contador "N conteúdos · Horário de Brasília"
- Coluna por dia (link para visão Dia) com "N itens" ou "Sem conteúdo neste dia."
- Item: cliente, tema, hora · formato, status → abre o post no espaço do cliente (?tab=content&post=id)

## Tarefas & rotina (/tasks)
- Header: sino com contador de não lidas → abre "Caixa de entrada"
- Cabeçalho: "UM BOM PROCESSO FAZ A CRIAÇÃO FLUIR — Tarefas & rotina." + botões Pessoas, Lembretes
- "Áreas de trabalho (N)": busca cliente/serviço; card por cliente (avatar, tipo, nome, segmento, "N de N entregas concluídas", Ver grupos & tarefas → /tasks/:clientId?period=AAAA-MM)
- Atalhos: N Atrasadas, N Para hoje, N Próximos 7 dias
- "O QUE MOVE SEUS PROJETOS — Entregas em tabela": Novo grupo, Pessoas, Lembretes, Nova tarefa
- Competência: Mês anterior, input mês, Próximo mês, Mês atual; Exportar lembretes (.ics)
- Busca (tarefa, resumo ou pessoa); filtros Status (A fazer/Em andamento/Aguardando/Concluída), Pessoa, Data (Atrasadas/Para hoje/Próximos 7 dias/Sem data)
- Grupos (acordeão com contagem; ex.: ESCOPO PRINCIPAL, TAREFAS RECORRENTES "Uma entrega por mês"): Adicionar tarefa, checkbox selecionar todas do grupo; colunas Título, Status (select inline), Pessoas (avatares + checkboxes inline), Data (date inline), Cliente (select inline), Entrega (N arquivo(s)); Nova tarefa no fim do grupo; vazio "Sua base está pronta. Adicione a primeira tarefa." + Criar tarefa
- Adicionar grupo; nota "Recorrentes têm status e materiais independentes a cada mês." ; rodapé "Horários em Brasília · mês"
- Caixa de entrada ("Lembretes e atualizações dos projetos"): abas Tudo / Não lidos (N), Marcar todas como lidas, aviso + link "Como receber", itens (ícone, tarefa, evento, cliente · autor · data, ponto de não lido); "Últimas 300 atualizações. Leituras individuais por conta."
- Modal Pessoas ("O TRABALHO ACONTECE EM CONJUNTO"): lista (nome, e-mail, "Você", Editar), Adicionar pessoa (Nome*, E-mail opcional) — não concede acesso; Fechar / Salvar pessoa
- Modal Lembretes ("UMA DATA, TODOS OS MESES"): explicação de recorrência mensal, atualização a cada minuto, exportar .ics (Google Agenda/Apple/Outlook), Baixar lembretes (.ics)
- Modal Novo grupo ("ORGANIZE AS ENTREGAS"): Nome*, Cliente (ou todos), Frequência (Tarefas pontuais / Recorrentes mensais), Cor; Cancelar / Salvar grupo
- Modal Tarefa ("<Cliente> / <GRUPO>"): abas Tarefa & entrega | Histórico
  - 01 A tarefa: (Editar base / recorrência — em tarefa existente) Cliente*, Título*, Descrição/orientação, Grupo, Status desta entrega, Data da entrega, Horário do lembrete, Pessoas responsáveis (checkbox); recorrente: Dia de cada mês*, A partir de*, Horário*
  - 02 O que foi entregue: Mostrar na aba do cliente, Link da entrega, Resumo da entrega; Apresentações & arquivos (N): Dos arquivos do cliente, Anexar arquivo (25MB/100MB vídeo), arquivo anexado + Retirar anexo
  - Histórico: timeline (autor, data, evento), Nova atualização da tarefa + Enviar atualização
  - Rodapé: Arquivar tarefa, Cancelar, Salvar entrega
- Seleção em massa de tarefas: "N entrega(s) selecionada(s)", Marcar como concluídas, Limpar seleção
- Atalhos Atrasadas/Para hoje/Próximos 7 dias aplicam filtro (botão Limpar)
- /tasks?view=overview = mesma tela geral

## Área de trabalho do cliente (/tasks/:clientId?period=)
- Breadcrumb Tarefas / <Cliente>; link "Todas as áreas de trabalho"
- Cabeçalho "ÁREA DE TRABALHO DO CLIENTE": avatar, nome, segmento, serviço; Perfil do cliente (→ /clients/:id), Arquivar área
- Atalhos Atrasadas / Para hoje / Próximos 7 dias
- "SEU ESCOPO, DO SEU JEITO — Entregas & rotina": mesmos controles da tabela geral (Novo grupo, Pessoas, Lembretes, Nova tarefa, competência, Exportar lembretes do cliente, busca, filtros, grupos, Adicionar grupo)

## Editor de vídeos (/agents/video) — "SPECTRA / AGENTES DE CRIAÇÃO"
- Breadcrumb Workspace / Agentes / Editor de vídeos; selo de status "Fila conectada ao Mac"
- NOVO PEDIDO — "Pedido de edição": Cliente, Formato (Reels orgânico, Criativo de anúncio, Seguir referência, Stories, Aula/explicação, Vídeo institucional), Enquadramento (9:16, 16:9, 4:5, 1:1), Duração desejada, Vincular ao post do calendário (depende do cliente), Para onde vai o clique, Link do vídeo de referência
- Diretrizes de edição: select Categoria + checkboxes de opções por categoria (entram na descrição com [campos]):
  - Começar: Primeiro vídeo do jeito padrão; Testar se a instalação deu certo
  - Editar: Anúncio IG/FB; Reels de conteúdo; Explicando com imagem em cima; Tela verde; Juntar várias tomadas
  - Com animação: Anúncio com animação; Reels dinâmico; VSL curta; Aula com abertura de impacto; Prova ocupando a tela; Frases fortes na tela; Explicação animada em tela cheia; Elemento pequeno sobreposto; Barra digitando pedido para IA; Medidor com agulha; Busca digitada com chamada; Lista no bloco de notas; Escolher o visual
  - Referência: Medir vídeo de referência; Editar no estilo da referência
  - Ajustar: Mudar só um trecho; Tirar pausas; Deixar mais curto; Trocar o gancho; Está parado; Coisa demais na tela; Texto em cima do rosto; Palavra errada na legenda; Animação num ponto; Mudar de formato
  - Som: Efeito sonoro só no essencial; Som em cada animação; Trilha no volume certo; Usar a minha música; Limpar barulho de fundo
  - Repetir e testar: Aprovado, pode seguir; Mesmo estilo em outro vídeo; Várias aberturas para testar; Continuar de onde parou
  - Celular: Editar o vídeo anexado; Escolher o estilo pelo nome
  - Conferir: Conferir antes de postar
  - Estilos de composição: Limpa; Tela dividida; Tela verde; Com animações
  - Legendas: Impacto; Caixa na palavra; Palavra gigante; Pulso; Fita; Papelaria; Discreta
  - Ganchos: Manchete; Tarjas; Balão; Marca-texto; Vidro escuro
- Direcionamento e ajustes (textarea); Criar pedido, Baixar pedido, Copiar pedido
- "Fila de edição": Atualizar fila; select Pedido (cliente · formato · status); detalhe: título, status (Rascunho), Solicitado por, Editar pedido, Excluir da produção; anexos: Vídeos brutos, Vídeo de referência, Imagens e prints (até 90MB); Iniciar edição no Mac

## Designer (/agents/design)
- "SPECTRA / AGENTES DE CRIAÇÃO — Designer." Selo "Em preparação"; placeholder "O agente de design começa aqui." + link Abrir clientes

## Equipe e acessos (/equipe) — "CONFIGURAÇÕES DO WORKSPACE"
- Layout próprio (sem sidebar): link "← Voltar ao Workspace"
- Botão Gerar convite
- "CONTAS DA SPECTRA — Membros e convites": regra (só o admin gerencia; Suspender mantém na lista; Excluir exige novo convite); linha do membro: nome · status (Ativo), e-mail, resumo do acesso ("Workspace completo, sem administrar equipe"), Editar acesso, Suspender, Excluir acesso
- Modal Gerar convite / Editar permissões ("EQUIPE SPECTRA"): Nome, E-mail (só no convite); perfis rápidos Só arquivos / Produção / Gestão de clientes; checkbox Acesso completo (clientes, valores, integrações e publicação; não administra equipe); permissões por área (Sem acesso / Pode visualizar / Pode editar): Arquivos, Tarefas, Clientes e conteúdo, CRM, Agentes de criação; "Limitar Arquivos a clientes específicos" (checkbox por cliente); Cancelar / Gerar convite (ou Editar permissões)
- Fluxo do convidado: link /cadastro (e-mail + código + senha ≥12)

## Estados e padrões transversais
- Estados vazios com microcopy inspiracional em todas as listas
- Status de conteúdo: Rascunho → Em aprovação → Ajuste → Aprovado → (Publicado/Publicado manualmente)
- Status de tarefa: A fazer, Em andamento, Aguardando, Concluída; arquivar
- Status de cliente: Ativo, Pausado, Encerrado; tipo Recorrente/Pontual/Misto
- Funil CRM: Lead novo → Contato iniciado → Diagnóstico → Proposta enviada → Negociação → Ganha/Perdida
- IA (OpenAI): briefing, análise estratégica (PDF), sistema visual/logo/elementos, datas estratégicas, calendário de conteúdo
- Integrações: Meta (Instagram/Facebook), Google Drive (links), Mac (fila de edição de vídeo), .ics
- Fuso: Horário de Brasília em todo lugar
- Módulos futuros sinalizados: Inteligência, Automações, Designer, Etapas 06–07 do onboarding, cobranças/financeiro
