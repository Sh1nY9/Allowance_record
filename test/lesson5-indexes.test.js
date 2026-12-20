// 5회 인덱스: 실험(bench/results.md) 결론대로 앱 DB 에 넣은 인덱스
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_idx';
let conn;

before(async () => {
    h.setupDb(DB, 'all');
    conn = await h.rootConn(DB);
});

after(async () => {
    if (conn) await conn.end();
});

async function indexColumns(name) {
    const [rows] = await conn.query('show index from expense where Key_name = ?', [name]);
    return rows.sort((a, b) => a.Seq_in_index - b.Seq_in_index).map((r) => r.Column_name);
}

test('날짜 인덱스 (spent_date)', async () => {
    assert.deepEqual(await indexColumns('idx_expense_date'), ['spent_date']);
});

test('복합 인덱스 (category_no, spent_date)', async () => {
    assert.deepEqual(await indexColumns('idx_expense_category_date'), ['category_no', 'spent_date']);
});

test('선두 열이 category_no 인 복합 인덱스가 외래키 자동 인덱스를 대신한다', async () => {
    assert.deepEqual(await indexColumns('fk_expense_category'), []);
    await assert.rejects(conn.query(
        "insert into expense (category_no, payment_no, amount, spent_date) values (999, 1, 100, '2026-09-20')"),
        (e) => e.errno === 1452);
});

test('메모 인덱스는 만들지 않았다 (앱의 메모 검색은 %…% 라 쓰이지 않는다)', async () => {
    const [rows] = await conn.query("show index from expense where Column_name = 'memo'");
    assert.equal(rows.length, 0);
});
