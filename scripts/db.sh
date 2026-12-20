#!/usr/bin/env bash
# Allowance Record 의 DB 를 만든다. root 비밀번호는 컨테이너 안의 환경 변수로만 쓰여
# 화면·명령줄·Git 어디에도 나타나지 않는다.
#
#   scripts/db.sh setup <db> <v1|all> [--sample]
#       <db> 를 지우고 새로 만든 뒤 db/v1 을 넣는다. all 이면 db/v2 의 마이그레이션을 번호순으로 더 넣는다.
#       --sample 이면 db/sample/sample.sql(화면·보고서용 표본)도 넣는다.
#       all 이면 앱 계정 둘(daa_app, daa_reader)의 비밀번호를 .secrets/app.env 의 값으로 맞춘다
#       (처음이면 무작위로 만든다).
#
#   scripts/db.sh bench
#       인덱스 실험용 DB allowance_bench 를 새로 만들고 100만 건을 넣는다(bench/schema.sql, bench/fill.sql).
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

# MySQL 8 의 기본 인증(caching_sha2_password)은 TLS 없이 접속하면 서버의 RSA 공개키로 비밀번호를
# 암호화해 보낸다. 그 키를 접속 중에 받지 않도록 서버의 공개키 파일을 미리 꺼내 둔다(앱이 읽는다).
save_public_key() {
  local tmp="$SECRETS/.mysql_public_key.$$"
  docker exec "$CONTAINER" cat /var/lib/mysql/public_key.pem > "$tmp"
  mv -f "$tmp" "$SECRETS/mysql_public_key.pem"
}

# 앱 계정 비밀번호 파일. 시험 파일들이 동시에 부를 수 있으므로 임시 파일에 다 쓴 뒤
# ln 으로 한 번에 놓는다(이미 있으면 ln 이 실패하고 먼저 만든 파일이 남는다).
ensure_app_env() {
  umask 077
  if [ ! -f "$SECRETS/app.env" ]; then
    local tmp="$SECRETS/.app.env.$$"
    { echo 'DB_USER=daa_app'
      printf 'DB_PASSWORD=%s\n' "$(new_password)"
      echo 'READER_USER=daa_reader'
      printf 'READER_PASSWORD=%s\n' "$(new_password)"
    } > "$tmp"
    ln "$tmp" "$SECRETS/app.env" 2>/dev/null || true
    rm -f "$tmp"
  fi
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
  save_public_key
  if [ "$stage" = all ]; then ensure_app_env; fi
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
    if [ "$stage" = all ]; then
      # 비밀번호는 이 stdin 으로만 전달한다(명령줄·화면에 나오지 않는다).
      ( set -a; . "$SECRETS/app.env"; set +a
        printf "ALTER USER 'daa_app'@'127.0.0.1' IDENTIFIED BY '%s' ACCOUNT UNLOCK;\n" "$DB_PASSWORD"
        printf "ALTER USER 'daa_reader'@'127.0.0.1' IDENTIFIED BY '%s' ACCOUNT UNLOCK;\n" "$READER_PASSWORD" )
    fi
    if [ -n "$sample" ]; then cat db/sample/sample.sql; fi
    echo "DO RELEASE_LOCK('allowance_setup');"
  } | as_root
}

cmd_bench() {
  local db=allowance_bench
  check_name "$db"
  ensure_server
  save_public_key
  {
    echo "DROP DATABASE IF EXISTS \`$db\`;"
    echo "CREATE DATABASE \`$db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
    echo "USE \`$db\`;"
    cat bench/schema.sql bench/fill.sql
  } | as_root
}

case "${1:-}" in
  setup) shift; cmd_setup "$@" ;;
  bench) cmd_bench ;;
  *) die "사용법: scripts/db.sh setup <db> <v1|all> [--sample] | scripts/db.sh bench" ;;
esac
