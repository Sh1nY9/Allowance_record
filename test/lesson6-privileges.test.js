// 6회 사용자와 권한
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

test('DB 구조 화면은 없다: 메뉴에 없고 /schema 는 404', async () => {
    const { body } = await h.get(app.url + '/');
    assert.doesNotMatch(body, /href="\/schema"/);
    assert.equal((await h.get(app.url + '/schema')).status, 404);
});

test('분석 화면(통계의 주별·월별·요일별, 자동 분석)은 읽기 계정으로 읽는다', async () => {
    // 읽기 계정의 비밀번호만 틀리게 띄우면, 읽기 계정을 쓰는 화면만 실패한다.
    const broken = await h.startApp(DB, 3111, { env: { READER_PASSWORD: 'wrong-password' } });
    try {
        for (const path of ['/stats?view=week', '/stats?view=month', '/stats?view=weekday', '/insights']) {
            assert.equal((await h.get(broken.url + path)).status, 500, path);
        }
        for (const path of ['/', '/stats', '/budget', '/category']) {
            assert.equal((await h.get(broken.url + path)).status, 200, path);
        }
    } finally {
        await broken.stop();
    }
});

test('GRANT → SHOW GRANTS → REVOKE 시연 스크립트', () => {
    const r = spawnSync('bash', [path.join(h.ROOT, 'scripts/demo-revoke.sh'), DB], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const afterGrant = r.stdout.indexOf('GRANT SELECT, INSERT ON `allowance_t_l6`.`expense`');
    const afterRevoke = r.stdout.indexOf('GRANT SELECT ON `allowance_t_l6`.`expense`');
    assert.ok(afterGrant >= 0 && afterRevoke > afterGrant, r.stdout);
});
