#!/usr/bin/env bash
# 앱을 띄운다. 접속 계정은 .secrets/app.env (scripts/db.sh 가 만든다).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .secrets/app.env ]; then
  set -a; . .secrets/app.env; set +a
else
  # 앱 계정을 만들기 전(6회 이전 단계)에는 root 로 띄운다.
  set -a; . .secrets/root.env; set +a
  export DB_USER=root DB_PASSWORD="$MYSQL_ROOT_PASSWORD"
  unset MYSQL_ROOT_PASSWORD
fi
export DB_NAME="${DB_NAME:-allowance_record}"
export DB_PUBLIC_KEY_FILE="$PWD/.secrets/mysql_public_key.pem"
exec node main.js
