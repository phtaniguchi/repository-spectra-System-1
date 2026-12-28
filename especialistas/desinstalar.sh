#!/bin/bash
# Desliga o verificador dos especialistas. Mantém ~/Spectra (aprendizados e histórico) e a chave no Keychain.
ROTULO="com.spectra.especialistas"
for r in "$ROTULO" "$ROTULO.editor"; do
  launchctl bootout "gui/$(id -u)/$r" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$r.plist"
done
echo "Verificador desligado. A pasta ~/Spectra continua no Mac."
