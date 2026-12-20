#!/usr/bin/env bash
# DAA 웹 화면을 띄운다. 기본 주소 http://127.0.0.1:5050
# MySQL 접속 정보는 .secrets/analyzer.env 에서 읽는다. DAA_SQLITE=allowance.db 를 주면 SQLite 로 동작한다.
set -euo pipefail
cd "$(dirname "$0")"
if [ -z "${DAA_SQLITE:-}" ] && [ -f .secrets/analyzer.env ]; then
  set -a; . .secrets/analyzer.env; set +a
fi
exec .venv/bin/python app.py
