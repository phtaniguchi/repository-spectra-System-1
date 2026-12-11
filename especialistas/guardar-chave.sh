#!/bin/bash
# Guarda a chave do Mac no Keychain lendo direto da área de transferência, depois de conferir o formato.
echo "1. No portal (Especialistas → Chave do Mac), clique em Copiar na chave."
echo "2. Volte aqui e aperte Enter."
read -r _
K="$(pbpaste)"
if [[ "$K" =~ ^spx_[0-9a-f]{64}$ ]]; then
  security add-generic-password -U -s spectra-especialistas -a mac -w "$K" && echo "Chave guardada. Pode fechar esta janela."
  printf '' | pbcopy   # limpa a área de transferência
else
  echo "O que está copiado não parece a chave do Mac (deveria começar com spx_). Copie a chave no portal e rode de novo."
fi
unset K
