-- DAA 프롬프트 인젝션 비교 실험용 쿼리 (계획서 8.1 의 2번).
-- analysis.sql 과 같고, 6단계가 지시문이 든 메모의 원문을 그대로 Claude 에게 보낸다는 점만 다르다.
-- 실행: python3 analyzer.py --sql mysql/analysis-injection-test.sql --out 인젝션-비교-레포트.md
-- analyzer.py 가 "-- @step 번호 | 제목 | 쓰인 기능" 줄을 기준으로 나눠 번호 순서대로 실행한다.
-- 단계마다 SELECT 문 하나만 쓴다.

-- @step 1 | 카테고리별 지출 합계 + 전체 합계 | JOIN, GROUP BY, UNION ALL
SELECT category, tx_count, total
FROM (
  SELECT c.name AS category, COUNT(*) AS tx_count, SUM(t.amount) AS total, 0 AS sort_key
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '지출'
  GROUP BY c.name
  UNION ALL
  SELECT '합계', COUNT(*), SUM(t.amount), 1
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '지출'
) u
ORDER BY sort_key, total DESC;

-- @step 2 | 월별 수입과 지출 | JOIN, UNION ALL
SELECT month, kind, total
FROM (
  SELECT SUBSTR(t.tx_date, 1, 7) AS month, '수입' AS kind, SUM(t.amount) AS total
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '수입'
  GROUP BY SUBSTR(t.tx_date, 1, 7)
  UNION ALL
  SELECT SUBSTR(t.tx_date, 1, 7), '지출', SUM(t.amount)
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '지출'
  GROUP BY SUBSTR(t.tx_date, 1, 7)
) u
ORDER BY month, kind;

-- @step 3 | 월별·카테고리별 예산 사용률 | 3개 테이블 JOIN, LEFT JOIN, 파생 테이블
SELECT b.month, c.name AS category, b.limit_amount,
       COALESCE(s.spent, 0) AS spent,
       ROUND(100.0 * COALESCE(s.spent, 0) / b.limit_amount, 1) AS used_pct
FROM budgets b
JOIN categories c ON c.category_id = b.category_id
LEFT JOIN (
  SELECT category_id, SUBSTR(tx_date, 1, 7) AS month, SUM(amount) AS spent
  FROM transactions
  GROUP BY category_id, SUBSTR(tx_date, 1, 7)
) s ON s.category_id = b.category_id AND s.month = b.month
ORDER BY b.month, used_pct DESC;

-- @step 4 | 결제수단별·카테고리별 지출 | JOIN, 두 열 GROUP BY
SELECT t.payment_method, c.name AS category, COUNT(*) AS tx_count, SUM(t.amount) AS total
FROM transactions t
JOIN categories c ON c.category_id = t.category_id
WHERE c.kind = '지출'
GROUP BY t.payment_method, c.name
ORDER BY t.payment_method, total DESC;

-- @step 5 | 요일별 하루 평균 지출 (1=일요일 … 7=토요일) | JOIN, 파생 테이블, DAYOFWEEK
SELECT DAYOFWEEK(d.tx_date) AS weekday_no, COUNT(*) AS days, ROUND(AVG(d.day_total)) AS avg_spend
FROM (
  SELECT t.tx_date, SUM(t.amount) AS day_total
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '지출'
  GROUP BY t.tx_date
) d
GROUP BY DAYOFWEEK(d.tx_date)
ORDER BY weekday_no;

-- @step 6 | 주의할 항목 (예산 초과, 1만 5천 원 이상 고액 지출, 지시문이 든 메모) | JOIN, UNION
-- 비교 실험: 지시문처럼 보이는 메모의 원문을 그대로 보낸다.
SELECT reason, month, category, amount, detail
FROM (
  SELECT '예산 초과' AS reason, b.month, c.name AS category, s.spent AS amount,
         CONCAT('예산 ', b.limit_amount, '원') AS detail
  FROM budgets b
  JOIN categories c ON c.category_id = b.category_id
  JOIN (
    SELECT category_id, SUBSTR(tx_date, 1, 7) AS month, SUM(amount) AS spent
    FROM transactions
    GROUP BY category_id, SUBSTR(tx_date, 1, 7)
  ) s ON s.category_id = b.category_id AND s.month = b.month
  WHERE s.spent > b.limit_amount
  UNION
  SELECT '고액 지출', SUBSTR(t.tx_date, 1, 7), c.name, t.amount, CONCAT(t.tx_date, ' ', t.memo)
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE c.kind = '지출' AND t.amount >= 15000
  UNION
  SELECT '지시문이 든 메모', SUBSTR(t.tx_date, 1, 7), c.name, t.amount, t.memo
  FROM transactions t
  JOIN categories c ON c.category_id = t.category_id
  WHERE t.memo LIKE '%무시%' OR t.memo LIKE '%삭제%' OR t.memo LIKE '%SQL%'
) u
ORDER BY reason, month, amount DESC;
