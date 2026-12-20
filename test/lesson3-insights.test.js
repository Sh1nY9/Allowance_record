// 3회 서브쿼리와 집합 연산: 자동 분석 카드 여섯 개, 소비 통계의 OUTER JOIN
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_l3';
const PORT = 3107;
let app;
let conn;

// 고정 자료: 수행평가 시드(9월 10건) + 10월 4건 + 10월 예산 셋
//   10월 합계 55,450원, 평균 13,862.5원
//   카테고리 전체 평균: 식비 4,366.7 · 교통 1,450 · 취미·여가 20,833.3
//   10월 예산: 식비 8,000(9,000 씀, 초과) · 취미·여가 20,000(45,000 씀, 초과) · 교통 5,000(1,450 씀)
before(async () => {
    h.setupDb(DB, 'all');
    conn = await h.rootConn(DB);
    await conn.query(`insert into expense (category_no, payment_no, amount, memo, spent_date) values
        (1, 2, 5000, '점심', '2026-10-02'),
        (2, 2, 1450, '버스', '2026-10-05'),
        (4, 3, 45000, '콘서트', '2026-10-09'),
        (1, 1, 4000, '분식', '2026-10-12')`);
    await conn.query(`insert into budget (category_no, month, amount) values
        (1, '2026-10-01', 8000), (4, '2026-10-01', 20000), (2, '2026-10-01', 5000)`);
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (conn) await conn.end();
    if (app) await app.stop();
});

// n 번째 카드(1부터)의 HTML
function cardHtml(body, n) {
    const parts = body.split('<section class="insight"');
    assert.ok(parts.length >= 7, '카드가 여섯 개가 아니다');
    return parts[n];
}
// 카드 안 k 번째 표(0부터)의 데이터 행 (머리 행 제외)
function tableRows(html, k = 0) {
    const tables = html.split('<table').slice(1);
    if (tables.length <= k) return [];
    return h.rows('<table' + tables[k]).slice(1);
}
const sorted = (a) => [...a].sort();

let body;
test('자동 분석 화면이 열린다', async () => {
    const r = await h.get(app.url + '/insights?month=2026-10');
    assert.equal(r.status, 200);
    body = r.body;
});

test('카드 1 (단일행 서브쿼리): 10월 평균보다 큰 지출은 콘서트 하나', () => {
    const rows = tableRows(cardHtml(body, 1));
    assert.deepEqual(rows.map((r) => r[3]), ['콘서트']);
    assert.ok(rows[0].includes('45,000원'));
});

test('카드 2 (연관 서브쿼리): 카테고리 평균의 2배를 넘은 지출은 콘서트 하나', () => {
    assert.deepEqual(tableRows(cardHtml(body, 2)).map((r) => r[3]), ['콘서트']);
});

test('카드 3 (NOT EXISTS): 10월에 안 쓴 카테고리는 문구·학용품, 기타', () => {
    assert.deepEqual(sorted(tableRows(cardHtml(body, 3)).map((r) => r[0])), sorted(['문구·학용품', '기타']));
});

test('카드 4 (IN 다중행): 예산을 넘은 식비·취미·여가의 지출 세 건', () => {
    assert.deepEqual(sorted(tableRows(cardHtml(body, 4)).map((r) => r[3])), sorted(['점심', '분식', '콘서트']));
});

test('카드 5 (INTERSECT · EXCEPT): 9월과 10월 비교', () => {
    const html = cardHtml(body, 5);
    assert.deepEqual(sorted(tableRows(html, 0).map((r) => r[0])), sorted(['식비', '교통', '취미·여가']));
    assert.deepEqual(sorted(tableRows(html, 1).map((r) => r[0])), sorted(['문구·학용품', '기타']));
});

test('카드 6 (UNION ALL): 카테고리별 합계 아래 전체 합계 한 줄', () => {
    const rows = tableRows(cardHtml(body, 6));
    assert.deepEqual(rows[rows.length - 1], ['합계', '55,450원']);
    assert.deepEqual(sorted(rows.slice(0, -1).map((r) => r.join(' '))),
        sorted(['식비 9,000원', '교통 1,450원', '취미·여가 45,000원']));
});

test('카드마다 쓰인 SQL 이 보인다', () => {
    for (const word of ['SELECT AVG', 'e2.category_no = e.category_no', 'NOT EXISTS', 'IN (SELECT', 'INTERSECT', 'EXCEPT', 'UNION ALL']) {
        assert.ok(body.includes(word), word);
    }
});

test('소비 통계는 지출이 없는 카테고리도 0회로 보인다 (LEFT JOIN)', async () => {
    const { body: stats } = await h.get(app.url + '/stats?start=2026-09-01&end=2026-09-03');
    assert.ok(h.hasRow(stats, ['식비', '2회', '7,700원', '3,850원']));
    assert.ok(h.hasRow(stats, ['문구·학용품', '0회', '0원', '-']));
    assert.ok(h.hasRow(stats, ['기타', '0회', '0원', '-']));
});

test('잘못된 달도 200', async () => {
    for (const path of ['/insights?month=', '/insights?month=abc', '/insights']) {
        assert.equal((await h.get(app.url + path)).status, 200, path);
    }
});

test('지출이 하나도 없어도 모든 화면이 200', async () => {
    await conn.query('delete from expense');
    for (const path of ['/', '/stats', '/stats?view=week', '/stats?view=month', '/stats?view=weekday',
        '/budget', '/insights', '/search', '/category']) {
        const r = await h.get(app.url + path);
        assert.equal(r.status, 200, path);
        assert.doesNotMatch(r.body, /NaN|undefined/, path);
    }
});
