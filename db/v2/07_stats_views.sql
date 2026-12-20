-- 소비 통계의 주별·요일별 탭이 읽는 뷰 (5회 뷰) ------------------------------------------
-- v_weekly: 주마다 횟수·합계·평균. 한 주는 월요일부터 일요일까지다.
--   WEEKDAY() 는 월요일 0 … 일요일 6 이므로, 날짜에서 그만큼 빼면 그 주의 월요일이 된다.
--   주 번호(WEEK) 대신 월요일 날짜로 묶어서 해가 바뀌는 주도 한 줄로 남는다.
CREATE OR REPLACE VIEW v_weekly AS
SELECT spent_date - INTERVAL WEEKDAY(spent_date) DAY AS week_start,
       COUNT(*) AS cnt,
       SUM(amount) AS total,
       ROUND(AVG(amount)) AS average
FROM expense
GROUP BY week_start;

-- v_weekday: 요일마다 횟수·합계·평균. 요일 일곱 줄을 UNION ALL 로 만들고 지출을 LEFT JOIN 해서
--   한 번도 안 쓴 요일도 0회로 남는다.
CREATE OR REPLACE VIEW v_weekday AS
SELECT d.no, d.name,
       COUNT(e.id) AS cnt,
       COALESCE(SUM(e.amount), 0) AS total,
       ROUND(AVG(e.amount)) AS average
FROM (SELECT 0 AS no, '월' AS name UNION ALL SELECT 1, '화' UNION ALL SELECT 2, '수'
      UNION ALL SELECT 3, '목' UNION ALL SELECT 4, '금' UNION ALL SELECT 5, '토'
      UNION ALL SELECT 6, '일') d
LEFT JOIN expense e ON WEEKDAY(e.spent_date) = d.no
GROUP BY d.no, d.name;
