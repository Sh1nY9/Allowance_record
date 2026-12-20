-- 1회 DDL ---------------------------------------------------------------
-- 예산 표: 카테고리마다, 달마다 예산 하나. month 는 그 달 1일(2026-09-01)로 적는다.
-- 외래키와 CHECK 는 2회 파일(02_constraints.sql)에서 ALTER TABLE 로 건다.
CREATE TABLE budget (
    category_no INT  NOT NULL,
    month       DATE NOT NULL,
    amount      INT  NOT NULL,
    PRIMARY KEY (category_no, month)
);

-- 이미 있는 표에 열 추가: 지출을 언제 입력했는지(쓴 날짜 spent_date 와 다르다).
-- DEFAULT 가 있으므로 원래 있던 행에도, 앞으로 이 열을 빼고 넣는 INSERT 에도 값이 채워진다.
ALTER TABLE expense
    ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
