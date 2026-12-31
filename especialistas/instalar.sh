#!/bin/bash
# Instala (ou atualiza) os especialistas da Spectra neste Mac.
# - Junta as pastas dos especialistas com ~/Spectra/agentes sem apagar nada: aprendizados ficam, e habilidades
#   aprovadas no portal (que só existem no Mac) são mantidas e copiadas de volta para o repositório
# - Copia o verificador para ~/Spectra/verificador
# - Liga o verificador a cada minuto (launchd, só enquanto você está logado no Mac)
# Não instala o Claude Code nem guarda a chave: esses dois passos são seus (veja README.md).
set -euo pipefail

ORIGEM="$(cd "$(dirname "$0")" && pwd)"
DESTINO="$HOME/Spectra"
ROTULO="com.spectra.especialistas"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || { echo "Node não encontrado. Instale o Node 18+ e rode de novo."; exit 1; }

mkdir -p "$DESTINO/agentes" "$DESTINO/verificador" "$DESTINO/logs" "$HOME/Library/LaunchAgents"

AVISOS=0
# Junta repositório e Mac sem perder nada. Para cada arquivo, compara três versões:
#   base = o que o instalador copiou da última vez (~/Spectra/agentes/X/.instalado)
#   mac  = o que está no Mac agora (pode ter mudado por proposta aprovada no portal)
#   repo = o que está no repositório agora
# Só o repositório mudou → atualiza o Mac. Só o Mac mudou → mantém e copia de volta para o repositório.
# Os dois mudaram → mantém a do Mac e avisa (nada é apagado).
sincronizar() {
  local pasta="$1" alvo="$2" base="$2/.instalado" rel
  mkdir -p "$base"
  { (cd "$pasta" && find . -type f) ; (cd "$alvo" && find . -type f -not -path "./.git/*" -not -path "./.instalado/*" -not -path "./.referencias/*"); } \
    | sed 's#^\./##' | grep -v -x -e "aprendizados.md" -e "propostas-de-habilidade.md" -e ".gitignore" | grep -v -e "\.DS_Store$" -e "\.do-repositorio$" | sort -u |
  while IFS= read -r rel; do
    local r="$pasta/$rel" m="$alvo/$rel" b="$base/$rel"
    if [ ! -f "$m" ]; then
      # Novo no repositório (ou nunca instalado): copia para o Mac.
      mkdir -p "$(dirname "$m")"; cp "$r" "$m"
    elif [ ! -f "$r" ]; then
      # Existe só no Mac (ex.: habilidade nova aprovada no portal): leva para o repositório.
      mkdir -p "$(dirname "$r")"; cp "$m" "$r"; echo "  ← $rel: veio do Mac (aprovado no portal); faça commit no repositório."
    elif cmp -s "$r" "$m"; then
      :
    elif [ -f "$b" ] && cmp -s "$m" "$b"; then
      cp "$r" "$m"                                   # só o repositório mudou
    elif [ -f "$b" ] && cmp -s "$r" "$b"; then
      cp "$m" "$r"; echo "  ← $rel: mantida a versão do Mac (aprovada no portal) e copiada para o repositório; faça commit."
    else
      cp "$r" "$m.do-repositorio"
      echo "  ⚠ $rel: mudou no Mac e no repositório. Mantive a do Mac; a do repositório ficou em $m.do-repositorio."
      echo "1" >> "$DESTINO/.avisos-instalacao"
      continue                                       # base fica como estava: o aviso volta até alguém juntar
    fi
    rm -f "$m.do-repositorio"
    mkdir -p "$(dirname "$b")"; cp "$r" "$b"         # nova base = versão que ficou nos dois lados
  done
}

rm -f "$DESTINO/.avisos-instalacao"
for pasta in "$ORIGEM"/agentes/*/; do
  pasta="${pasta%/}"
  nome="$(basename "$pasta")"
  alvo="$DESTINO/agentes/$nome"
  mkdir -p "$alvo"
  echo "Especialista $nome:"
  # Aprendizados e propostas ficam como estão no Mac.
  [ -f "$alvo/aprendizados.md" ] || { [ -f "$pasta/aprendizados.md" ] && cp "$pasta/aprendizados.md" "$alvo/"; }
  sincronizar "$pasta" "$alvo"
  grep -qx ".instalado/" "$alvo/.gitignore" 2>/dev/null || printf '.instalado/\n*.do-repositorio\n' >> "$alvo/.gitignore"
  grep -qx ".referencias/" "$alvo/.gitignore" 2>/dev/null || printf '.referencias/\n' >> "$alvo/.gitignore"
  if [ ! -d "$alvo/.git" ]; then git -C "$alvo" init -q; fi
  git -C "$alvo" config user.name "Especialista $nome"
  git -C "$alvo" config user.email "especialista@spectra.local"
  git -C "$alvo" add -A && git -C "$alvo" commit -q -m "Instalação/atualização do $nome" >/dev/null 2>&1 || true
done
[ -f "$DESTINO/.avisos-instalacao" ] && AVISOS=1

cp "$ORIGEM/verificador/verificar.mjs" "$ORIGEM/verificador/editar.mjs" "$ORIGEM/verificador/pecas-edicao.mjs" "$ORIGEM/verificador/cenas-edicao.mjs" "$ORIGEM/verificador/desenhos-edicao.mjs" "$ORIGEM/verificador/repeticoes-edicao.mjs" "$ORIGEM/verificador/ganchos.mjs" "$ORIGEM/verificador/banco-fotos.mjs" "$ORIGEM/verificador/modelos.mjs" "$ORIGEM/verificador/textos-arte.mjs" "$ORIGEM/verificador/estilos-carrossel.mjs" "$ORIGEM/verificador/estilos-carrossel.json" "$ORIGEM/verificador/movimento.mjs" "$ORIGEM/verificador/movimento-carrossel.js" "$ORIGEM/verificador/opcoes-edicao.json" "$DESTINO/verificador/"

# ligar <rótulo> [opção]: uma rodada por minuto. A edição de vídeo tem a sua, para não segurar os outros agentes.
ligar() {
  local rotulo="$1" opcao="${2:-}" tipo="${3:-Background}" plist="$HOME/Library/LaunchAgents/$1.plist"
  cat > "$plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$rotulo</string>
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>$DESTINO/verificador/verificar.mjs</string>${opcao:+<string>$opcao</string>}</array>
  <key>StartInterval</key><integer>60</integer>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>$tipo</string>
  <key>LowPriorityIO</key><$([ "$tipo" = Background ] && echo true || echo false)/>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin</string></dict>
  <key>StandardOutPath</key><string>$DESTINO/logs/launchd.log</string>
  <key>StandardErrorPath</key><string>$DESTINO/logs/launchd.log</string>
</dict>
</plist>
PL
  launchctl bootout "gui/$(id -u)/$rotulo" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$plist"
}
ligar "$ROTULO"
ligar "$ROTULO.editor" --editor Standard   # como tarefa de fundo, o Mac só daria os núcleos lentos ao vídeo
echo "Especialistas instalados em $DESTINO. O verificador roda agora e depois a cada minuto."
echo "Registro: $DESTINO/logs/verificador.log"
if ! ls "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell >/dev/null 2>&1 \
   && [ ! -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]; then
  echo "Aviso: nenhum navegador para gerar as artes. O Designer fica 'em breve' até instalar o Google Chrome."
fi
[ "$AVISOS" = 1 ] && echo "ATENÇÃO: há arquivos que mudaram nos dois lados (veja os ⚠ acima). Peça ao Claude para juntar." || true
