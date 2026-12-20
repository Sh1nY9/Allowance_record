# 인덱스 실험 결과

- 실행: 2026-12-20 22:02 (KST), MySQL 8.4.11, 버퍼 풀 512MB, expense 1,000,000행 (scripts/db.sh bench 로 만든 고정 데이터)
- 단계는 누적이다. 시간은 예열 1회 뒤 7회 실행의 중앙값(ms), 같은 컴퓨터의 Node.js 에서 질의를 보내고 결과를 다 받을 때까지.

## 질의

- **Q1** 한 달 기간 조회, 최근순 50건 (지출 목록)  
  `SELECT id, spent_date, category_no, amount, memo FROM expense WHERE spent_date >= '2026-10-01' AND spent_date < '2026-11-01' ORDER BY spent_date DESC, id DESC LIMIT 50`
- **Q2** 월별 집계 (월별 통계)  
  `SELECT DATE_FORMAT(spent_date, '%Y-%m') AS m, COUNT(*), SUM(amount) FROM expense GROUP BY m`
- **Q3** 카테고리 + 기간 집계 (소비 통계)  
  `SELECT COUNT(*), SUM(amount) FROM expense WHERE category_no = 2 AND spent_date >= '2026-01-01' AND spent_date < '2026-07-01'`
- **Q4** 메모에 '버스'가 들어간 지출  
  `SELECT COUNT(*) FROM expense WHERE memo LIKE '%버스%'`
- **Q5** 메모가 '버스'로 시작하는 지출  
  `SELECT COUNT(*) FROM expense WHERE memo LIKE '버스%'`

## 실행 시간 (ms)

| 질의 | S0 기본키만 | S1 + (spent_date) | S2 + (category_no, spent_date) | S3 + (memo) |
|---|---:|---:|---:|---:|
| Q1 | 172.0 | 2.0 | 1.2 | 1.6 |
| Q2 | 460.9 | 470.3 | 452.0 | 460.6 |
| Q3 | 129.9 | 264.5 | 75.9 | 73.6 |
| Q4 | 130.1 | 105.9 | 129.0 | 104.7 |
| Q5 | 108.8 | 90.2 | 90.5 | 13.5 |

## 실행 계획 (EXPLAIN 의 type / key / rows)

| 질의 | S0 | S1 | S2 | S3 |
|---|---|---|---|---|
| Q1 | ALL / - / 1094101 | range / idx_date / 56712 | range / idx_date / 57764 | range / idx_date / 57764 |
| Q2 | ALL / - / 1094101 | ALL / - / 1443293 | ALL / - / 726789 | ALL / - / 1425172 |
| Q3 | ALL / - / 1094101 | range / idx_date / 328952 | range / idx_cat_date / 77854 | range / idx_cat_date / 83896 |
| Q4 | ALL / - / 1094101 | ALL / - / 1443293 | ALL / - / 726789 | index / idx_memo / 1425172 |
| Q5 | ALL / - / 1094101 | ALL / - / 1443293 | ALL / - / 726789 | range / idx_memo / 126610 |

## 인덱스의 비용

| 단계 | 인덱스 만들기 (ms) | 기본키 밖 인덱스 크기 (MB) | 1만 건 INSERT (ms, 5회 중앙값) |
|---|---:|---:|---:|
| S0 기본키만 | - | 0.0 | 53.9 |
| S1 + (spent_date) | 1071.1 | 14.5 | 80.4 |
| S2 + (category_no, spent_date) | 1213.2 | 44.9 | 126.6 |
| S3 + (memo) | 3543.9 | 89.1 | 215.0 |

## EXPLAIN ANALYZE (실제 실행 계획, 첫 줄)

### S0 기본키만

**Q1**

```
-> Limit: 50 row(s)  (cost=112222 rows=50) (actual time=228..228 rows=50 loops=1)
```

**Q2**

```
-> Table scan on <temporary>  (actual time=522..522 rows=35 loops=1)
```

**Q3**

```
-> Aggregate: count(0), sum(expense.amount)  (cost=113438 rows=1) (actual time=191..191 rows=1 loops=1)
```

**Q4**

```
-> Aggregate: count(0)  (cost=124378 rows=1) (actual time=194..194 rows=1 loops=1)
```

**Q5**

```
-> Aggregate: count(0)  (cost=124378 rows=1) (actual time=178..178 rows=1 loops=1)
```

### S1 + (spent_date)

**Q1**

```
-> Limit: 50 row(s)  (cost=25521 rows=50) (actual time=0.983..0.99 rows=50 loops=1)
```

**Q2**

```
-> Table scan on <temporary>  (actual time=473..473 rows=35 loops=1)
```

**Q3**

```
-> Aggregate: count(0), sum(expense.amount)  (cost=151318 rows=1) (actual time=264..264 rows=1 loops=1)
```

**Q4**

```
-> Aggregate: count(0)  (cost=163176 rows=1) (actual time=157..157 rows=1 loops=1)
```

**Q5**

```
-> Aggregate: count(0)  (cost=163176 rows=1) (actual time=142..142 rows=1 loops=1)
```

### S2 + (category_no, spent_date)

**Q1**

```
-> Limit: 50 row(s)  (cost=25994 rows=50) (actual time=0.661..0.667 rows=50 loops=1)
```

**Q2**

```
-> Table scan on <temporary>  (actual time=515..515 rows=35 loops=1)
```

**Q3**

```
-> Aggregate: count(0), sum(expense.amount)  (cost=42820 rows=1) (actual time=74..74 rows=1 loops=1)
```

**Q4**

```
-> Aggregate: count(0)  (cost=83566 rows=1) (actual time=161..161 rows=1 loops=1)
```

**Q5**

```
-> Aggregate: count(0)  (cost=83566 rows=1) (actual time=145..145 rows=1 loops=1)
```

### S3 + (memo)

**Q1**

```
-> Limit: 50 row(s)  (cost=25994 rows=50) (actual time=0.967..0.975 rows=50 loops=1)
```

**Q2**

```
-> Table scan on <temporary>  (actual time=517..517 rows=35 loops=1)
```

**Q3**

```
-> Aggregate: count(0), sum(expense.amount)  (cost=46143 rows=1) (actual time=77.8..77.8 rows=1 loops=1)
```

**Q4**

```
-> Aggregate: count(0)  (cost=161163 rows=1) (actual time=166..166 rows=1 loops=1)
```

**Q5**

```
-> Aggregate: count(0)  (cost=41148 rows=1) (actual time=20.1..20.1 rows=1 loops=1)
```

