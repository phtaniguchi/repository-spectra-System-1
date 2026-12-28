# Especialistas da Spectra (rodam no Mac do Pedro)

Os especialistas são o Claude Code rodando com a **assinatura do Claude do Pedro**, um por pasta, cada um com
suas instruções (`CLAUDE.md`), habilidades (`.claude/skills/`) e aprendizados (`aprendizados.md`).

## Como funciona
1. A equipe pede tudo ao **Diretor** ("Falar com o Diretor", em qualquer tela). O pedido entra na fila (`demandas`); a cada
   rodada o Diretor lê primeiro, reparte entre os especialistas e eles já começam na mesma rodada. Se faltar algo, ele pergunta.
2. A cada minuto o **verificador** (`verificador/verificar.mjs`) avisa que o Mac está ligado e confere a fila.
   **Fila vazia não gasta nada da assinatura**: o Claude só é chamado quando há pedido.
3. Havendo pedido, o especialista escreve (só pode ler a própria pasta: não edita arquivos, não roda comandos,
   não acessa a internet) e o **Revisor de compliance** confere. A entrega cai na **fila de aprovação** do portal.
4. Aprendizados pequenos do ofício entram sozinhos em `aprendizados.md` (com histórico no git da pasta).
   Mudanças de habilidade viram **proposta no portal** (Especialistas → Propostas de habilidade); só o
   administrador aprova, e a aprovada é gravada no Mac na rodada seguinte.
5. Depois de entregar, o especialista recebe a decisão da equipe (aprovado, ajuste ou rejeitado, com o comentário)
   e reflete sobre ela uma vez: é assim que ele aprende com o seu retorno.
6. Se a cota da assinatura acabar, o pedido fica "Aguardando cota" e volta a ser tentado em 1 hora.
   **Nunca** usa chave de API: o verificador remove `ANTHROPIC_API_KEY` antes de chamar o Claude.

## Instalação (uma vez)
1. **Claude Code de linha de comando**, logado com a assinatura (não com chave de API):
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```
   ```bash
   ~/.local/bin/claude
   ```
   No Claude Code, digite `/login`, escolha a conta do Claude (assinatura) e depois `/exit`.
2. **Chave do Mac**: no portal, Especialistas → Chave do Mac → Gerar chave. Rode o ajudante abaixo, copie a chave
   no portal e tecle Enter no Terminal. Ele confere o formato (`spx_…`), guarda no Keychain e limpa a área de
   transferência. (Não use `$(pbpaste)` colando o próprio comando: aí o comando é que fica copiado.)
   ```bash
   bash especialistas/guardar-chave.sh
   ```
3. **Instalar e ligar o verificador**:
   ```bash
   bash especialistas/instalar.sh
   ```
4. Em até 1 minuto o topo do portal mostra "Mac do Pedro online" e o Redator aparece como "Pronto".

## Dia a dia
- Registro: `~/Spectra/logs/verificador.log`
- Desligar: `bash especialistas/desinstalar.sh` (mantém aprendizados e a chave).
- Atualizar instruções/habilidades depois de mudar este repositório: rode `instalar.sh` de novo
  (não apaga `aprendizados.md` nem `propostas-de-habilidade.md` do Mac).
- A **edição de Reels** (`verificador/editar.mjs`) tem uma rodada própria (`verificar.mjs --editor`, tarefa `com.spectra.especialistas.editor`), para um vídeo
  em edição não segurar os outros agentes. Usa o editor de vídeo instalado em `~/.claude/skills/editor-video`, que **não** faz parte deste repositório
  (a licença não permite copiar). Trabalha em `~/Spectra/edicoes`, que se limpa sozinha. Teste sem a plataforma: `node editar.mjs <pasta> <video> [--opcoes escolhas.json] [--imagens a.jpg,b.png]`.
  As escolhas de cada vídeo ("Como você quer este vídeo?") ficam em `verificador/opcoes-edicao.json`, lista única do site e do Mac. Só aparece na tela
  o que tem `"pronta": true`, e só se marca isso depois de testar com vídeo.
- O verificador só roda com o Mac ligado, acordado e com o Pedro logado. Mac dormindo = "desligado" no portal;
  os pedidos esperam na fila.
- Trocar a chave: gere outra no portal, guarde com `guardar-chave.sh` (substitui a anterior) e desative a antiga no portal.

## Levar para um servidor (Fase 5)
As pastas `agentes/` são as mesmas; troca-se só quem chama o Claude (Agent SDK com chave de API, com aprovação do Pedro).

## Atualizar sem perder habilidades aprovadas
Rode `bash especialistas/instalar.sh` de novo sempre que o repositório mudar. Ele junta os dois lados sem apagar nada:
- mudou só no repositório → o Mac é atualizado;
- mudou só no Mac (proposta aprovada no portal) → fica a do Mac, e ela é copiada para o repositório (faça commit);
- mudou nos dois → fica a do Mac, a do repositório vai para `SKILL.md.do-repositorio` e aparece um aviso ⚠ até alguém juntar.
Aprendizados (`aprendizados.md`) nunca são tocados.

## Designer (artes em PNG)
O Designer monta cada arte como uma página HTML e o verificador transforma em PNG com um navegador sem janela
(o Chromium do Playwright, se existir, ou o Google Chrome). Sem navegador, o Designer fica "em breve" no portal.
- A arte só pode usar fontes do Google e imagens do próprio Storage do cliente. O verificador recusa qualquer outro
  endereço e ainda injeta uma regra de segurança no navegador (sem script, sem outros endereços).
- Os PNGs sobem para o Storage com uma autorização de uso único, presa ao pedido em produção (30 min, até 12 imagens).
- Ao aprovar, as artes vão para Arquivos (pasta "A usar") e, se o pedido veio de um post, para a etapa Mídia do post.
