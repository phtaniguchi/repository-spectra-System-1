#!/bin/bash
# Instala (ou atualiza) os especialistas da Spectra neste Mac.
# - Copia as pastas dos especialistas para ~/Spectra/agentes (sem apagar aprendizados já acumulados)
# - Copia o verificador para ~/Spectra/verificador
# - Liga o verificador a cada 5 minutos (launchd, só enquanto você está logado no Mac)
# Não instala o Claude Code nem guarda a chave: esses dois passos são seus (veja README.md).
set -euo pipefail

ORIGEM="$(cd "$(dirname "$0")" && pwd)"
DESTINO="$HOME/Spectra"
ROTULO="com.spectra.especialistas"
PLIST="$HOME/Library/LaunchAgents/$ROTULO.plist"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || { echo "Node não encontrado. Instale o Node 18+ e rode de novo."; exit 1; }

mkdir -p "$DESTINO/agentes" "$DESTINO/verificador" "$DESTINO/logs" "$HOME/Library/LaunchAgents"

for pasta in "$ORIGEM"/agentes/*/; do
  nome="$(basename "$pasta")"
  alvo="$DESTINO/agentes/$nome"
  mkdir -p "$alvo"
  # Instruções e habilidades vêm do repositório; aprendizados e propostas ficam como estão no Mac.
  rsync -a --exclude "aprendizados.md" --exclude "propostas-de-habilidade.md" "$pasta" "$alvo/"
  [ -f "$alvo/aprendizados.md" ] || { [ -f "$pasta/aprendizados.md" ] && cp "$pasta/aprendizados.md" "$alvo/"; }
  if [ ! -d "$alvo/.git" ]; then
    git -C "$alvo" init -q && git -C "$alvo" add -A && git -C "$alvo" -c user.name="Especialista $nome" -c user.email="especialista@spectra.local" commit -q -m "Instalação do $nome"
  fi
  git -C "$alvo" config user.name "Especialista $nome"
  git -C "$alvo" config user.email "especialista@spectra.local"
done

cp "$ORIGEM/verificador/verificar.mjs" "$DESTINO/verificador/verificar.mjs"

cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$ROTULO</string>
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>$DESTINO/verificador/verificar.mjs</string></array>
  <key>StartInterval</key><integer>300</integer>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin</string></dict>
  <key>StandardOutPath</key><string>$DESTINO/logs/launchd.log</string>
  <key>StandardErrorPath</key><string>$DESTINO/logs/launchd.log</string>
</dict>
</plist>
PL

launchctl bootout "gui/$(id -u)/$ROTULO" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Especialistas instalados em $DESTINO. O verificador roda agora e depois a cada 5 minutos."
echo "Registro: $DESTINO/logs/verificador.log"
