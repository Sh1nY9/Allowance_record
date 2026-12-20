// 5회 뷰: v_expense(원본 listSql), v_monthly, v_budget_status, v_category_month, v_weekly, v_weekday
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_l5';
let conn;

before(async () => {
    h.setupDb(DB, 'all');
    conn = await h.rootConn(DB);
});

after(async () => {
    if (conn) await conn.end();
});

test('뷰 여섯 개가 있다', async () => {
    const [rows] = await conn.query(
        'select table_name as n from information_schema.views where table_schema = ? order by table_name', [DB]);
    assert.deepEqual(rows.map((r) => r.n), ['v_budget_status', 'v_category_month', 'v_expense', 'v_monthly', 'v_weekday', 'v_weekly']);
});

test('v_expense 는 원본 listSql 의 JOIN 과 같은 행을 돌려준다', async () => {
    const [rows] = await conn.query('select id, category, payment, amount, memo from v_expense where id = 5');
    assert.deepEqual(rows[0], { id: 5, category: '취미·여가', payment: '간편결제', amount: 12000, memo: '친구와 영화' });
    const [[{ n }]] = await conn.query('select count(*) as n from v_expense');
    assert.equal(n, 10);
});

test('v_monthly: 2026년 9월 10회 41,100원 평균 4,110원', async () => {
    const [rows] = await conn.query('select month, cnt, total, average from v_monthly');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].month, '2026-09-01');
    assert.equal(Number(rows[0].cnt), 10);
    assert.equal(Number(rows[0].total), 41100);
    assert.equal(Number(rows[0].average), 4110);
});

test('v_category_month: 9월은 카테고리 다섯 줄, 합계 41,100원', async () => {
    const [rows] = await conn.query("select category, cnt, total from v_category_month where month = '2026-09-01'");
    assert.equal(rows.length, 5);
    assert.equal(rows.reduce((s, r) => s + Number(r.total), 0), 41100);
});

test('v_budget_status: 식비 예산 15,000원에 17,200원을 써서 초과', async () => {
    await conn.query("insert into budget (category_no, month, amount) values (1, '2026-09-01', 15000)");
    const [[row]] = await conn.query(
        "select budget, spent, remaining, rate, is_over from v_budget_status where category_no = 1 and month = '2026-09-01'");
    assert.equal(Number(row.budget), 15000);
    assert.equal(Number(row.spent), 17200);
    assert.equal(Number(row.remaining), -2200);
    assert.equal(Number(row.rate), 114.7);
    assert.equal(Number(row.is_over), 1);
});

test('v_weekly: 한 주는 월요일부터, 9월 시드는 세 주이고 합계는 41,100원', async () => {
    const [rows] = await conn.query('select week_start, cnt, total from v_weekly order by week_start');
    assert.deepEqual(rows.map((r) => [r.week_start, r.cnt, Number(r.total)]), [
        ['2026-08-31', 5, 22650], ['2026-09-07', 4, 14950], ['2026-09-14', 1, 3500]
    ]);
});

test('v_weekday: 요일 일곱 줄(월~일), 안 쓴 요일도 0회', async () => {
    const [rows] = await conn.query('select name, cnt, total from v_weekday order by no');
    assert.deepEqual(rows.map((r) => [r.name, r.cnt, Number(r.total)]), [
        ['월', 0, 0], ['화', 4, 15450], ['수', 1, 1450], ['목', 2, 5200], ['금', 1, 1500], ['토', 1, 5500], ['일', 1, 12000]
    ]);
});

test('집계 뷰는 고칠 수 없다(1288)', async () => {
    await assert.rejects(conn.query('update v_monthly set total = 0'), (e) => e.errno === 1288);
});
