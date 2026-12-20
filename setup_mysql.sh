#!/usr/bin/env bash
# DAA 전용 MySQL 을 띄우고 schema.sql · seed.sql 을 넣는다.
# 비밀번호는 .secrets/ 에 무작위로 만들어 두고, 화면·명령줄·Git 어디에도 내보내지 않는다.
set -euo pipefail
cd "$(dirname "$0")"

SECRETS=.secrets
umask 077
mkdir -p "$SECRETS"

new_password() { python3 -c 'import secrets; print(secrets.token_urlsafe(18))'; }

if [ ! -f "$SECRETS/root.env" ]; then
  printf 'MYSQL_ROOT_PASSWORD=%s\n' "$(new_password)" > "$SECRETS/root.env"
  echo "만듦: $SECRETS/root.env"
fi
if [ ! -f "$SECRETS/analyzer.env" ]; then
  {
    echo 'MYSQL_HOST=127.0.0.1'
    echo 'MYSQL_PORT=3307'
    echo 'MYSQL_USER=analyzer'
    printf 'MYSQL_PASSWORD=%s\n' "$(new_password)"
    echo 'MYSQL_DB=allowance'
  } > "$SECRETS/analyzer.env"
  echo "만듦: $SECRETS/analyzer.env"
fi

docker compose up -d

# 컨테이너 안의 root 비밀번호 환경변수로 접속한다 (값이 명령줄에 나타나지 않는다).
as_root() {
  docker exec -i daa-mysql sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -h127.0.0.1 -P3307 --default-character-set=utf8mb4 "$@"' sh "$@"
}

printf 'MySQL 준비 기다리는 중'
for _ in $(seq 1 90); do
  if as_root -e 'SELECT 1' >/dev/null 2>&1; then break; fi
  printf '.'; sleep 2
done
echo
as_root -e 'SELECT 1' >/dev/null

echo "schema.sql 넣는 중"; as_root < mysql/schema.sql
echo "seed.sql 넣는 중";   as_root < mysql/seed.sql

# analyzer 계정 비밀번호를 .secrets/analyzer.env 의 값으로 바꾸고 잠금을 푼다 (stdin 으로만 전달).
(
  set -a; . "$SECRETS/analyzer.env"; set +a
  printf "ALTER USER 'analyzer'@'127.0.0.1' IDENTIFIED BY '%s' ACCOUNT UNLOCK;\n" "$MYSQL_PASSWORD"
) | as_root

as_root -N -e "SELECT CONCAT('거래 ', COUNT(*), '건') FROM allowance.transactions"
echo "끝. 분석기 실행 전: set -a; . $SECRETS/analyzer.env; set +a"
