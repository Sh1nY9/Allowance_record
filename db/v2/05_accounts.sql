-- 6회 사용자와 권한 -----------------------------------------------------------
-- 계정 이름에는 접속하는 곳(호스트)까지 들어간다. 앱은 같은 컴퓨터에서 TCP 로 접속하므로
-- 'localhost' 가 아니라 '127.0.0.1' 로 만든다('localhost' 계정은 TCP 접속과 맞지 않아 거부되었다).
-- 비밀번호는 여기 적지 않는다: scripts/db.sh 가 .secrets/app.env 의 값으로 ALTER USER 하고 잠금을 푼다.
CREATE USER IF NOT EXISTS 'daa_app'@'127.0.0.1' ACCOUNT LOCK;
CREATE USER IF NOT EXISTS 'daa_reader'@'127.0.0.1' ACCOUNT LOCK;

-- 쓰기 화면용: 네 표의 데이터만 바꿀 수 있다. CREATE·ALTER·DROP 같은 DDL 권한은 없다.
GRANT SELECT ON `@DB@`.* TO 'daa_app'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON `@DB@`.expense  TO 'daa_app'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON `@DB@`.budget   TO 'daa_app'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON `@DB@`.category TO 'daa_app'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON `@DB@`.payment  TO 'daa_app'@'127.0.0.1';

-- 분석 화면용: 읽기만. 표까지 SELECT 를 주는 것은 information_schema 와 SHOW CREATE TABLE 이
-- 권한 있는 객체만 보여 주고, 자동 분석이 category 표를 직접 읽기 때문이다. SHOW VIEW 는 뷰 정의를 읽는 권한.
GRANT SELECT, SHOW VIEW ON `@DB@`.* TO 'daa_reader'@'127.0.0.1';
