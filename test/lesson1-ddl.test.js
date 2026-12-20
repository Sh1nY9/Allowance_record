// 1회 DDL: CREATE TABLE budget, ALTER TABLE expense ADD COLUMN created_at ... DEFAULT
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_l1';
let conn;

before(async () => {
    h.setupDb(DB, 'all');
    conn = await h.rootConn(DB);
});

after(async () => {
    if (conn) await conn.end();
});

test('expense.created_at 은 NOT NULL, 기본값 CURRENT_TIMESTAMP', async () => {
    const [[col]] = await conn.query(
        `select data_type, is_nullable, column_default from information_schema.columns
         where table_schema = ? and table_name = 'expense' and column_name = 'created_at'`, [DB]);
    assert.ok(col, 'created_at 열이 없다');
    assert.equal(col.DATA_TYPE, 'datetime');
    assert.equal(col.IS_NULLABLE, 'NO');
    assert.equal(col.COLUMN_DEFAULT, 'CURRENT_TIMESTAMP');
});

test('created_at 을 빼고 넣어도 등록 시각이 채워진다', async () => {
    await conn.query(
        "insert into expense (category_no, payment_no, amount, memo, spent_date) values (1, 1, 1000, 'ddl 시험', '2026-09-20')");
    const [[row]] = await conn.query("select created_at from expense where memo = 'ddl 시험'");
    assert.match(row.created_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});

test('budget 의 기본키는 (category_no, month)', async () => {
    const [cols] = await conn.query(
        `select column_name as c from information_schema.key_column_usage
         where table_schema = ? and table_name = 'budget' and constraint_name = 'PRIMARY'
         order by ordinal_position`, [DB]);
    assert.deepEqual(cols.map((r) => r.c), ['category_no', 'month']);
});

test('같은 카테고리·같은 달 예산은 두 번 넣을 수 없다', async () => {
    await conn.query("insert into budget (category_no, month, amount) values (1, '2026-09-01', 10000)");
    await assert.rejects(
        conn.query("insert into budget (category_no, month, amount) values (1, '2026-09-01', 20000)"),
        (e) => e.errno === 1062);
});
