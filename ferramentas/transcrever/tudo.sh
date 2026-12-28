#!/bin/sh
# Uso: TRANSCREVER=/pasta/de/trabalho sh tudo.sh [pasta-questoes]. Rode preparar.py antes.
cd "$(dirname "$0")" && export TRANSCREVER="${TRANSCREVER:-/tmp/transcrever}"
python3 -W ignore monta.py $(cat "$TRANSCREVER/ids.txt") > "$TRANSCREVER/monta.log" 2>&1
grep ERRO "$TRANSCREVER/monta.log"
rm -f "$TRANSCREVER"/conf/*
python3 -W ignore confere.py 4 $(cat "$TRANSCREVER/ids.txt") > "$TRANSCREVER/confere.log" 2>&1
python3 suspeitas.py && python3 falta.py | grep -v ' topo ' && [ -n "$1" ] && python3 -W ignore exporta.py "$1"
