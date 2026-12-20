-- v1: 수행평가 때의 표 세 개. 원본 DDL 이 남아 있지 않아 기획서의 열 정의로 다시 만들었다.
-- 외래키·CHECK 는 원본에 있었는지 알 수 없어 넣지 않았고, v2 에서 ALTER TABLE 로 건다(2회).
CREATE TABLE category (
    id   INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(20) NOT NULL
);

CREATE TABLE payment (
    id   INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(20) NOT NULL
);

CREATE TABLE expense (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    category_no INT NOT NULL,
    payment_no  INT NOT NULL,
    amount      INT NOT NULL,
    memo        VARCHAR(50) NULL,
    spent_date  DATE NOT NULL
);
