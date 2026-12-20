-- 5회 인덱스: 100만 건 실험(bench/results.md)의 결론으로 넣는 인덱스 ------------------------
-- (spent_date): 자동 분석 카드와 조건별 조회·소비 통계의 기간 조건은 "날짜 범위"로 읽는다.
--   실험 Q1(한 달 범위, 최근순 50건)이 172.0 ms → 2.0 ms. LIMIT 이 있는 가장 좋은 경우다.
--   지출 목록(/)은 범위도 LIMIT 도 없이 전부 읽으므로 이 인덱스의 덕을 보지 않고,
--   예산 화면의 v_budget_status 는 DATE_FORMAT 으로 전체를 묶으므로 이 인덱스를 쓰지 않는다.
CREATE INDEX idx_expense_date ON expense (spent_date);

-- (category_no, spent_date): 소비 통계와 월 × 카테고리 표는 "카테고리별로, 기간 안에서" 읽는다.
--   실험 Q3(카테고리 + 반년 집계)이 전체 읽기 129.9 ms, 날짜 인덱스만 있을 때 264.5 ms(오히려 느려졌다),
--   이 복합 인덱스로 75.9 ms. 선두 열이 category_no 라 외래키 fk_expense_category 의 검사에도 쓰이므로,
--   MySQL 은 외래키가 자동으로 만든 (category_no) 인덱스를 지우고 이 인덱스를 대신 쓴다.
CREATE INDEX idx_expense_category_date ON expense (category_no, spent_date);

-- (memo) 는 만들지 않는다: 앱의 메모 검색은 LIKE '%…%' 라서 인덱스로 범위를 좁힐 수 없다
--   실험 Q4 는 메모 인덱스가 있어도 인덱스 전체를 훑을 뿐이라 105~130 ms 로 인덱스 없을 때와 차이가 없었고
--   (버퍼 풀 128MB 에서 1103.0 → 105.2 ms 로 빨라진 것은 표가 메모리에 다 안 들어갔기 때문이다),
--   '버스%' 처럼 앞이 정해진 Q5 만 90.5 → 13.5 ms 로 좁혀졌다.
--   인덱스가 늘면 입력이 느려진다: 1만 건 INSERT 가 인덱스 0개 53.9 ms → 3개 215.0 ms.
