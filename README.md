# Allowance Record

수업에서 배운 SQL 로 키운 소비 통계 가계부.

수행평가로 만든 「소비 통계 가계부」(Node.js · Express · mysql2, 테이블 3개)를 출발점(v1)으로 다시 세우고,
그 뒤 데이터베이스 프로그래밍 수업 1~6회에서 배운 내용을 하나씩 가계부 기능으로 더했다.
분석은 AI 가 아니라 DB 가 맡는다: 뷰가 매번 다시 계산하는 소비 통계(분류별 · 주별 · 월별 · 요일별),
서브쿼리와 집합 연산으로 만든 「자동 분석」.

## 실행

필요한 것: Docker, Node.js 18 이상, 패키지 설치 도구(bun 또는 npm).

```bash
bun install                                         # 또는 npm install
scripts/db.sh setup allowance_record all --sample   # MySQL 컨테이너를 띄우고 DB·계정·표본 데이터를 만든다
scripts/run.sh                                      # http://127.0.0.1:3000
```

- `scripts/db.sh` 가 처음 돌 때 root 비밀번호와 앱 계정 비밀번호를 무작위로 만들어 `.secrets/`(Git 제외)에 둔다.
  비밀번호는 명령줄이나 화면에 나오지 않는다.
- MySQL 은 `compose.yaml` 의 `daa-mysql`(mysql:8.4) 컨테이너로, 이 컴퓨터 안 `127.0.0.1:3307` 에서만 접속된다.
- `setup <db> v1` 은 수행평가 때의 표 세 개와 시드 10건만, `all` 은 그 위에 `db/v2/` 마이그레이션을 번호순으로 더 넣는다.
- `setup` 은 그 DB 를 **지우고** 새로 만든다. 쓰던 데이터가 있는 DB 에 다시 돌리면 그 데이터는 사라진다.

시험과 실험:

```bash
node --test test/*.test.js      # 시험 83개. 시험 파일마다 자기 DB(allowance_t_*)를 새로 만든다
scripts/db.sh bench             # 인덱스 실험용 DB allowance_bench 에 100만 건
node bench/run.js               # 실험 실행, 결과를 bench/results.md 에 쓴다
scripts/demo-revoke.sh          # 6회 GRANT → SHOW GRANTS → REVOKE 시연
```

제출한 보고서는 `report/보고서.pdf` 이다. 다시 만들려면(앱을 3000 번 포트에 띄운 상태에서):

```bash
node report/build.js all <출력 폴더>   # 화면 캡처 → report/보고서.md → <출력 폴더>/보고서.pdf
```

## 수업 회차 → 기능

| 출처 | 기능 | 화면 |
|---|---|---|
| 수행평가 발표 「더 해 보고 싶은 것」 | 연결 풀, 천 단위 쉼표, 예산 설정, 소비 통계의 주별 · 월별 · 요일별 탭 | 전체, `/stats?view=week·month·weekday`, `/budget` |
| 1회 DDL | `CREATE TABLE budget`, `ALTER TABLE expense ADD COLUMN created_at … DEFAULT CURRENT_TIMESTAMP` | — |
| 2회 제약 · 참조 무결성 | 이미 있는 표에 FK(RESTRICT · CASCADE) · CHECK · UNIQUE, 카테고리 · 결제수단 관리 | `/category` |
| 3회 서브쿼리 · 집합 연산 | 자동 분석 카드 6개(단일행 · 연관 · NOT EXISTS · IN · INTERSECT/EXCEPT · UNION ALL), 통계의 LEFT JOIN, 월 × 카테고리의 CROSS JOIN | `/insights`, `/stats` |
| 4회 트랜잭션 | 지난달 예산 복사(전체 ROLLBACK), 예산 일괄 저장(줄마다 SAVEPOINT), 카테고리 합치기(다섯 문장 한 트랜잭션) | `/budget`, `/category` |
| 5회 뷰 · 인덱스 | 원본 `listSql` → 뷰 `v_expense`, 통계 뷰 다섯(`v_weekly` · `v_monthly` · `v_category_month` · `v_weekday` · `v_budget_status`), 실험으로 고른 인덱스 둘 | 전체 |
| 6회 사용자 · 권한 | 쓰기 계정 `daa_app` 과 읽기 전용 `daa_reader`, 분석 화면은 읽기 계정으로만 질의 | `/stats` 의 주별 · 월별 · 요일별, `/insights` |
| 수업 밖 (하나) | 미래 날짜를 막는 트리거: CHECK 에는 `CURDATE()` 를 쓸 수 없어서 | 등록 · 수정 |
| 탐구 | 지출 100만 건 인덱스 실험 | [bench/results.md](bench/results.md) |

## 원본 → 업그레이드

| | 수행평가(v1) | 지금 |
|---|---|---|
| DB 연결 | `createConnection` 하나, 접속 정보가 코드에 | 연결 풀 둘(쓰기 · 읽기 계정), 접속 정보는 환경 변수 |
| 표 | category · payment · expense | + budget, expense.created_at |
| 무결성 | 앱의 입력 검사만 | + FK · CHECK · UNIQUE · 트리거(앱 검사 1차, DB 제약 2차) |
| DB 오류 | `if (err) throw err` | `dbError()`: DB 가 거부한 입력은 400 과 안내 문구, 나머지는 500 |
| 목록 질의 | JS 변수 `listSql` 의 JOIN | 뷰 `v_expense` |
| 화면 | 목록 · 등록 · 상세 · 수정 · 삭제 · 조건별 조회 · 소비 통계 | + 소비 통계의 주별 · 월별 · 요일별 탭 · 예산 · 자동 분석 · 카테고리 관리 |
| 화면 틀 | 왼쪽 메뉴 | 위쪽 메뉴, 지금 보는 화면 표시 |
| 금액 표시 | 숫자 그대로 | 천 단위 쉼표 |
| 계정 | 하나 | 쓰기 · 읽기 전용 둘, DDL 권한 없음 |
| 인덱스 | 기본키만 | + `(spent_date)`, `(category_no, spent_date)` |
| 시험 | 없음 | `node:test` 83개 |

원본 소스는 `main.js` · `template.js` 둘만 남아 있었다. 테이블 생성 SQL 과 시드는 남아 있지 않아 기획서의 열 정의와
발표자료 화면으로 다시 만들었고(`db/v1/`), id 는 날짜순으로 다시 매겼다. 원본 그대로의 상태는 커밋 `ae68acb` 에 있다.
그 뒤로는 기능 하나에 커밋 하나다(`git log --reverse`).

## 인덱스 실험 요약

지출 100만 건(`allowance_bench`, 기본키만 둔 같은 모양의 표)에서 인덱스를 하나씩 더하며 앱이 쓰는 모양의 질의 다섯 개를
쟀다. 전체 표와 실행 계획은 [bench/results.md](bench/results.md).

- 한 달 범위 최근순 50건: `(spent_date)` 인덱스로 172.0 → 2.0 ms (기간 조건이 있는 조회. 지출 목록 화면은 범위 없이 전부 읽는다).
- 카테고리 + 기간 집계: 날짜 인덱스만 있으면 오히려 129.9 → 264.5 ms 로 느려지고, `(category_no, spent_date)` 복합 인덱스로 75.9 ms.
- 월별 집계(모든 행을 읽는 질의)는 어떤 인덱스로도 약 460 ms 그대로.
- 메모 `LIKE '%버스%'` 는 메모 인덱스가 있어도 범위를 좁히지 못하고, `LIKE '버스%'` 만 90.5 → 13.5 ms.
- 인덱스가 늘면 입력이 느려진다: 1만 건 INSERT 가 인덱스 0개 53.9 ms → 3개 215.0 ms.

그래서 앱 DB 에는 `(spent_date)` 와 `(category_no, spent_date)` 만 넣었다(`db/v2/06_indexes.sql`).

## 구조

```
main.js  template.js            앱 (원본 구조: 콜백 db.query, 템플릿 문자열 HTML)
db/v1/                          수행평가 때의 표와 시드 10건
db/v2/01_ddl.sql … 07_stats_views.sql   수업 회차 순서의 마이그레이션 (07 은 주별 · 요일별 통계 뷰)
db/sample/                      화면 · 보고서용 표본(2026년 10~11월), make-sample.js 가 sample.sql 을 만든다
bench/                          인덱스 실험 (schema · fill · run.js · results.md)
test/                           node:test 시험
scripts/                        db.sh(DB 만들기) · run.sh(앱 실행) · demo-revoke.sh(권한 시연)
report/                         보고서 원고, 제출한 PDF, PDF 만들기
compose.yaml                    MySQL 컨테이너
```
