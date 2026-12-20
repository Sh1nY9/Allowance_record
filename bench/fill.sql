-- 100만 건 만들기. 무작위 함수 대신 행 번호 n 의 계산식으로 값을 정하므로 몇 번을 돌려도 같은 데이터가 나온다.
-- 0~9 숫자 표를 여섯 번 교차 조인(CROSS JOIN)하면 n = 0 ~ 999999.
CREATE TABLE digits (d INT PRIMARY KEY);
INSERT INTO digits VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9);

-- 카테고리 비율(n % 20): 식비 8 · 교통 5 · 문구·학용품 2 · 취미·여가 3 · 기타 2  (40·25·10·15·10 %)
-- 날짜: 2024-01-01 ~ 2026-11-30 (1065일), 메모: 카테고리마다 넷 중 하나
--   '버스'로 시작하는 메모 = 교통의 1/4 → 6.25 %, '버스'가 들어간 메모 = 거기에 '시내 버스카드 충전' → 8.75 %
INSERT INTO expense (id, category_no, payment_no, amount, memo, spent_date)
SELECT n + 1,
       cat,
       (n * 7 + n DIV 11) % 3 + 1,
       CASE cat
           WHEN 1 THEN 2000 + (h % 90) * 100
           WHEN 2 THEN 1250 + (h % 30) * 100
           WHEN 3 THEN  500 + (h % 50) * 100
           WHEN 4 THEN 3000 + (h % 200) * 100
           ELSE        1000 + (h % 100) * 100
       END,
       ELT(cat,
           ELT(m + 1, '점심 김밥', '편의점 간식', '저녁 떡볶이', '카페 음료'),
           ELT(m + 1, '버스 등교', '지하철', '택시', '기차'),
           ELT(m + 1, '볼펜 구입', '공책', '프린트', '형광펜'),
           ELT(m + 1, '웹툰 결제', '친구와 영화', '노래방', '게임 아이템'),
           ELT(m + 1, '반 모금', '선물', '기부', '시내 버스카드 충전')),
       DATE '2024-01-01' + INTERVAL (h2 % 1065) DAY
FROM (
    SELECT n,
           CASE WHEN n % 20 < 8 THEN 1
                WHEN n % 20 < 13 THEN 2
                WHEN n % 20 < 15 THEN 3
                WHEN n % 20 < 18 THEN 4
                ELSE 5 END AS cat,
           (n * 2654435761) % 4294967296 AS h,
           (n * 1103515245 + 12345) % 2147483648 AS h2,
           (n DIV 20 * 3 + n) % 4 AS m
    FROM (SELECT a.d + b.d * 10 + c.d * 100 + d.d * 1000 + e.d * 10000 + f.d * 100000 AS n
          FROM digits a, digits b, digits c, digits d, digits e, digits f) nums
) t;

DROP TABLE digits;
SELECT COUNT(*) AS 행, SUM(amount) AS 합계, MIN(spent_date) AS 처음, MAX(spent_date) AS 마지막 FROM expense;
