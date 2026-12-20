-- 5회 뷰 -------------------------------------------------------------------
-- v_expense: 수행평가 때 main.js 의 listSql 변수에 있던 JOIN 을 DB 뷰로 옮겼다.
--   지난번에는 JS 문자열을 이어 붙였고, 이번에는 DB 가 그 질의를 이름으로 갖고 있다.
CREATE OR REPLACE VIEW v_expense AS
SELECT e.id, e.spent_date, c.name AS category, p.name AS payment, e.amount, e.memo,
       e.category_no, e.payment_no
FROM expense e
JOIN category c ON e.category_no = c.id
JOIN payment  p ON e.payment_no  = p.id;

-- v_monthly: 달마다 횟수·합계·평균 (월별 통계 화면)
CREATE OR REPLACE VIEW v_monthly AS
SELECT CAST(DATE_FORMAT(spent_date, '%Y-%m-01') AS DATE) AS month,
       COUNT(*) AS cnt,
       SUM(amount) AS total,
       ROUND(AVG(amount)) AS average
FROM expense
GROUP BY month;

-- v_budget_status: 예산마다 그 달 지출·남은 금액·사용률·초과 여부 (예산 화면, 자동 분석)
--   지출이 없는 달의 예산도 보이도록 지출 합계를 LEFT JOIN 하고 없으면 0.
CREATE OR REPLACE VIEW v_budget_status AS
SELECT b.category_no, c.name AS category, b.month,
       b.amount AS budget,
       COALESCE(s.spent, 0) AS spent,
       b.amount - COALESCE(s.spent, 0) AS remaining,
       ROUND(COALESCE(s.spent, 0) / b.amount * 100, 1) AS rate,
       COALESCE(s.spent, 0) > b.amount AS is_over
FROM budget b
JOIN category c ON c.id = b.category_no
LEFT JOIN (
    SELECT category_no, CAST(DATE_FORMAT(spent_date, '%Y-%m-01') AS DATE) AS month, SUM(amount) AS spent
    FROM expense
    GROUP BY category_no, month
) s ON s.category_no = b.category_no AND s.month = b.month;

-- v_category_month: 지출이 있는 달 × 모든 카테고리 (월별 통계의 월 × 카테고리 표)
--   CROSS JOIN 으로 모든 조합을 만들고 지출을 LEFT JOIN 해서 안 쓴 칸은 0 이 된다.
CREATE OR REPLACE VIEW v_category_month AS
SELECT m.month, c.id AS category_no, c.name AS category,
       COUNT(e.id) AS cnt,
       COALESCE(SUM(e.amount), 0) AS total
FROM (SELECT DISTINCT CAST(DATE_FORMAT(spent_date, '%Y-%m-01') AS DATE) AS month FROM expense) m
CROSS JOIN category c
LEFT JOIN expense e
       ON e.category_no = c.id
      AND e.spent_date >= m.month
      AND e.spent_date <  m.month + INTERVAL 1 MONTH
GROUP BY m.month, c.id, c.name;
