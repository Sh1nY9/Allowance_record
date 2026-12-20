-- 수업 밖 하나: 미래 날짜의 지출을 막는 트리거 ------------------------------------
-- 처음에는 CHECK (spent_date <= CURDATE()) 로 막으려 했지만 MySQL 이 거부했다:
--   ERROR 3814 (HY000): An expression of a check constraint 'chk_expense_not_future'
--   contains disallowed function: curdate.
-- CHECK 는 언제 검사해도 같은 결과가 나와야 하는데 CURDATE() 는 날마다 값이 바뀌기 때문이다.
-- 그래서 행을 넣거나 고치기 직전(BEFORE)에 검사하는 트리거로 막는다.
DELIMITER //

CREATE TRIGGER trg_expense_future_insert BEFORE INSERT ON expense
FOR EACH ROW
BEGIN
    IF NEW.spent_date > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '미래 날짜의 지출은 등록할 수 없습니다.';
    END IF;
END//

CREATE TRIGGER trg_expense_future_update BEFORE UPDATE ON expense
FOR EACH ROW
BEGIN
    IF NEW.spent_date > CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '미래 날짜의 지출은 등록할 수 없습니다.';
    END IF;
END//

DELIMITER ;
