#!/usr/bin/env bash
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  echo "Preparando o ambiente pela primeira vez..."
  python3 -m venv .venv
fi
source .venv/bin/activate
python -m pip install -q --disable-pip-version-check -r requirements.txt
python server.py
