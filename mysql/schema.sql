-- DAA: 용돈 가계부 DB 스키마. root 계정으로 실행한다.
SET NAMES utf8mb4;

DROP DATABASE IF EXISTS allowance;
CREATE DATABASE allowance DEFAULT CHARACTER SET utf8mb4;
USE allowance;

CREATE TABLE categories (
  category_id INT PRIMARY KEY,
  name        VARCHAR(20) NOT NULL UNIQUE,
  kind        ENUM('수입', '지출') NOT NULL
);

CREATE TABLE transactions (
  tx_id          INT PRIMARY KEY,
  tx_date        DATE        NOT NULL,
  category_id    INT         NOT NULL,
  amount         INT         NOT NULL CHECK (amount > 0),
  payment_method VARCHAR(10) NOT NULL,
  memo           VARCHAR(200),
  FOREIGN KEY (category_id) REFERENCES categories(category_id),
  INDEX idx_tx_date (tx_date),
  INDEX idx_tx_category (category_id)
);

CREATE TABLE budgets (
  category_id  INT     NOT NULL,
  month        CHAR(7) NOT NULL,
  limit_amount INT     NOT NULL,
  PRIMARY KEY (category_id, month),
  FOREIGN KEY (category_id) REFERENCES categories(category_id)
);

-- 분석기 전용 계정: SELECT 만 허용 (최소 권한 원칙).
-- MySQL 계정은 '이름'@'접속해 오는 곳' 으로 구분된다. 분석기(PyMySQL)는 TCP 로 접속하므로
-- 같은 컴퓨터에서 와도 'localhost' 가 아니라 '127.0.0.1' 로 보인다.
-- 비밀번호는 이 파일에 쓰지 않는다. 계정을 잠가 만든 뒤, setup_mysql.sh 가
-- .secrets/analyzer.env 의 비밀번호로 바꾸면서 잠금을 푼다.
DROP USER IF EXISTS 'analyzer'@'127.0.0.1';
CREATE USER 'analyzer'@'127.0.0.1' IDENTIFIED BY 'change-this-password' ACCOUNT LOCK;
GRANT SELECT ON allowance.* TO 'analyzer'@'127.0.0.1';
