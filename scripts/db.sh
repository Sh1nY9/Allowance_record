#!/usr/bin/env bash
# Allowance Record 의 DB 를 만든다. root 비밀번호는 컨테이너 안의 환경 변수로만 쓰여
# 화면·명령줄·Git 어디에도 나타나지 않는다.
#
#   scripts/db.sh setup <db> <v1|all> [--sample]
#       <db> 를 지우고 새로 만든 뒤 db/v1 을 넣는다. all 이면 db/v2 의 마이그레이션을 번호순으로 더 넣는다.
#       --sample 이면 db/sample/sample.sql(화면·보고서용 표본)도 넣는다.
set -euo pipefail
cd "$(dirname "$0")/.."

SECRETS=.secrets
CONTAINER=daa-mysql

die() { echo "db.sh: $*" >&2; exit 1; }
new_password() { python3 -c 'import secrets; print(secrets.token_urlsafe(18))'; }

as_root() {
  docker exec -i "$CONTAINER" sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -h127.0.0.1 -P3307 --default-character-set=utf8mb4 "$@"' sh "$@"
}

ensure_server() {
  umask 077
  mkdir -p "$SECRETS"
  if [ ! -f "$SECRETS/root.env" ]; then
    printf 'MYSQL_ROOT_PASSWORD=%s\n' "$(new_password)" > "$SECRETS/root.env"
  fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" != "true" ]; then
    docker compose up -d >&2
  fi
  for _ in $(seq 1 90); do
    if as_root -e 'SELECT 1' >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  die "MySQL 이 준비되지 않았다"
}

# 지워도 되는 DB 이름만 받는다: allowance_ 로 시작하는 것. (allowance, mysql, sys 같은 이름은 거부)
check_name() {
  [[ "$1" =~ ^allowance_[a-z0-9_]+$ ]] || die "DB 이름은 allowance_ 로 시작하는 소문자·숫자·밑줄만: $1"
}

cmd_setup() {
  local db="${1:-}" stage="${2:-}" sample="${3:-}"
  check_name "$db"
  [[ "$stage" == v1 || "$stage" == all ]] || die "단계는 v1 또는 all: $stage"
  [[ -z "$sample" || "$sample" == --sample ]] || die "알 수 없는 인자: $sample"
  ensure_server
  {
    # 시험 파일들이 동시에 setup 을 부르므로 한 번에 하나씩 돌게 잠근다(세션이 끝나면 풀린다).
    echo "DO GET_LOCK('allowance_setup', 120);"
    echo "DROP DATABASE IF EXISTS \`$db\`;"
    echo "CREATE DATABASE \`$db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
    echo "USE \`$db\`;"
    cat db/v1/schema.sql db/v1/seed.sql
    if [ "$stage" = all ]; then
      for f in db/v2/*.sql; do
        [ -e "$f" ] || continue
        sed "s/@DB@/$db/g" "$f"
      done
    fi
    if [ -n "$sample" ]; then cat db/sample/sample.sql; fi
    echo "DO RELEASE_LOCK('allowance_setup');"
  } | as_root
}

case "${1:-}" in
  setup) shift; cmd_setup "$@" ;;
  *) die "사용법: scripts/db.sh setup <db> <v1|all> [--sample]" ;;
esac
