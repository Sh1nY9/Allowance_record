// 6회 사용자와 권한 + 5회 데이터 사전(/schema)
//   권한은 관리자 화면이 아니라 각 계정으로 새로 접속해서 확인한다.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const h = require('./helpers');

const DB = 'allowance_t_l6';
const PORT = 3109;
let app;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (app) await app.stop();
});

const denied = (e) => e.errno === 1142;

test('앱 계정과 읽기 계정이 따로 있다', () => {
    assert.ok(h.hasAppAccounts(), '.secrets/app.env 가 없다');
    const env = h.readEnv('.secrets/app.env');
    assert.equal(env.DB_USER, 'daa_app');
    assert.equal(env.READER_USER, 'daa_reader');
});

test('읽기 계정: SELECT 는 되고 INSERT·UPDATE·DELETE 는 거부(1142)', async () => {
    const conn = await h.readerConn(DB);
    try {
        const [[row]] = await conn.query('select count(*) as n from v_expense');
        assert.equal(row.n, 10);
        await assert.rejects(conn.query(
            "insert into expense (category_no, payment_no, amount, spent_date) values (1, 1, 100, '2026-09-20')"), denied);
        await assert.rejects(conn.query("update category set name = '바뀜' where id = 1"), denied);
        await assert.rejects(conn.query('delete from budget'), denied);
    } finally {
        await conn.end();
    }
});

test('앱 계정: 데이터는 바꿀 수 있지만 표 구조(DDL)는 못 바꾼다(1142)', async () => {
    const conn = await h.appConn(DB);
    try {
        await conn.query("insert into budget (category_no, month, amount) values (1, '2026-09-01', 1000)");
        await conn.query('delete from budget');
        await assert.rejects(conn.query('drop table expense'), denied);
        await assert.rejects(conn.query('alter table expense add column x int'), denied);
        await assert.rejects(conn.query('create table t (i int)'), denied);
    } finally {
        await conn.end();
    }
});

test('DB 구조 화면: 표·뷰·제약·인덱스·CREATE TABLE·권한이 보인다', async () => {
    const r = await h.get(app.url + '/schema');
    assert.equal(r.status, 200);
    for (const word of ['expense', 'v_budget_status', 'fk_budget_category', 'CASCADE', 'RESTRICT',
        'chk_expense_amount', 'uq_category_name', 'PRIMARY', 'fk_expense_category', 'CREATE TABLE `budget`']) {
        assert.ok(r.body.includes(word), word);
    }
});

test('DB 구조 화면은 읽기 계정으로 읽는다', async () => {
    const { body } = await h.get(app.url + '/schema');
    assert.match(body, /GRANT SELECT, SHOW VIEW ON `allowance_t_l6`\.\* TO `daa_reader`@`127\.0\.0\.1`/);
    assert.doesNotMatch(body, /daa_app/);
});

test('DB 구조 화면의 권한은 이 DB 와 전역(*.*) 줄만 (다른 DB 의 권한은 보이지 않는다)', async () => {
    const root = await h.rootConn(DB);
    const other = 'allowance_t_zz_other';
    try {
        await root.query(`GRANT SELECT ON \`${other}\`.* TO 'daa_reader'@'127.0.0.1'`);
        const { body } = await h.get(app.url + '/schema');
        assert.ok(!body.includes(other), '다른 DB 의 권한이 보인다');
        assert.match(body, /GRANT USAGE ON \*\.\* TO `daa_reader`@`127\.0\.0\.1`/);
        assert.match(body, /GRANT SELECT, SHOW VIEW ON `allowance_t_l6`\.\*/);
    } finally {
        await root.query(`REVOKE SELECT ON \`${other}\`.* FROM 'daa_reader'@'127.0.0.1'`);
        await root.end();
    }
});

test('GRANT → SHOW GRANTS → REVOKE 시연 스크립트', () => {
    const r = spawnSync('bash', [path.join(h.ROOT, 'scripts/demo-revoke.sh'), DB], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const afterGrant = r.stdout.indexOf('GRANT SELECT, INSERT ON `allowance_t_l6`.`expense`');
    const afterRevoke = r.stdout.indexOf('GRANT SELECT ON `allowance_t_l6`.`expense`');
    assert.ok(afterGrant >= 0 && afterRevoke > afterGrant, r.stdout);
});
