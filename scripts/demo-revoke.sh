#!/usr/bin/env bash
# 6회 GRANT · SHOW GRANTS · REVOKE 시연. 임시 계정을 만들어 권한을 줬다가 하나를 빼앗고 지운다.
#   scripts/demo-revoke.sh [db]   (기본 allowance_record)
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${1:-allowance_record}"
[[ "$DB" =~ ^allowance_[a-z0-9_]+$ ]] || { echo "DB 이름은 allowance_ 로 시작: $DB" >&2; exit 1; }
USER_AT="'daa_demo'@'127.0.0.1'"

as_root() {
  docker exec -i daa-mysql sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -h127.0.0.1 -P3307 --default-character-set=utf8mb4 "$@"' sh "$@"
}
# 문장을 보여 주고 실행한다(결과는 표 모양으로).
run() {
  echo "mysql> $1"
  printf '%s\n' "$1" | as_root -t
  echo
}

# 비밀번호가 든 문장은 화면에 내지 않고 stdin 으로만 보낸다.
echo "mysql> CREATE USER $USER_AT IDENTIFIED BY '(무작위)';"
printf "DROP USER IF EXISTS %s; CREATE USER %s IDENTIFIED BY '%s';\n" \
  "$USER_AT" "$USER_AT" "$(python3 -c 'import secrets; print(secrets.token_urlsafe(18))')" | as_root
echo

run "GRANT SELECT, INSERT ON \`$DB\`.expense TO $USER_AT;"
run "SHOW GRANTS FOR $USER_AT;"
run "REVOKE INSERT ON \`$DB\`.expense FROM $USER_AT;"
run "SHOW GRANTS FOR $USER_AT;"
run "DROP USER $USER_AT;"
