-- 2회 제약 조건과 참조 무결성 -----------------------------------------------
-- 제약은 이미 있는 데이터에도 적용된다. 걸기 전에 어기는 행이 몇 개인지 먼저 센다(모두 0 이어야 한다).
SELECT '없는 카테고리를 가리키는 지출' AS 검사, COUNT(*) AS 행
  FROM expense e WHERE NOT EXISTS (SELECT 1 FROM category c WHERE c.id = e.category_no)
UNION ALL
SELECT '없는 결제수단을 가리키는 지출', COUNT(*)
  FROM expense e WHERE NOT EXISTS (SELECT 1 FROM payment p WHERE p.id = e.payment_no)
UNION ALL
SELECT '금액이 0 이하인 지출', COUNT(*) FROM expense WHERE amount <= 0
UNION ALL
SELECT '이름이 겹치는 카테고리', COUNT(*) - COUNT(DISTINCT name) FROM category
UNION ALL
SELECT '이름이 겹치는 결제수단', COUNT(*) - COUNT(DISTINCT name) FROM payment;

-- 지출이 남아 있는 카테고리·결제수단은 지울 수 없다(RESTRICT).
ALTER TABLE expense
    ADD CONSTRAINT fk_expense_category FOREIGN KEY (category_no) REFERENCES category (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_expense_payment  FOREIGN KEY (payment_no)  REFERENCES payment (id)  ON DELETE RESTRICT,
    ADD CONSTRAINT chk_expense_amount  CHECK (amount > 0);

-- 카테고리를 지우면 그 카테고리의 예산은 함께 지워진다(CASCADE).
ALTER TABLE budget
    ADD CONSTRAINT fk_budget_category FOREIGN KEY (category_no) REFERENCES category (id) ON DELETE CASCADE,
    ADD CONSTRAINT chk_budget_amount  CHECK (amount > 0),
    ADD CONSTRAINT chk_budget_month   CHECK (DAY(month) = 1);

ALTER TABLE category ADD CONSTRAINT uq_category_name UNIQUE (name);
ALTER TABLE payment  ADD CONSTRAINT uq_payment_name  UNIQUE (name);
