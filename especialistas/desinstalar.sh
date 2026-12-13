#!/bin/bash
# Desliga o verificador dos especialistas. Mantém ~/Spectra (aprendizados e histórico) e a chave no Keychain.
ROTULO="com.spectra.especialistas"
launchctl bootout "gui/$(id -u)/$ROTULO" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$ROTULO.plist"
echo "Verificador desligado. A pasta ~/Spectra continua no Mac."
