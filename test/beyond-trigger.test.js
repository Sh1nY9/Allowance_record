// 수업 밖 하나: 미래 날짜를 막는 트리거 (CHECK 에는 CURDATE() 를 쓸 수 없다)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_trg';
const PORT = 3104;
const MESSAGE = '미래 날짜의 지출은 등록할 수 없습니다.';
let app;
let conn;
let today;
let tomorrow;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
    conn = await h.rootConn(DB);
    // 날짜는 JS 가 아니라 DB 의 CURDATE() 로 정한다(트리거가 쓰는 기준과 같게).
    const [[d]] = await conn.query(
        "select date_format(curdate(), '%Y-%m-%d') as today, date_format(curdate() + interval 1 day, '%Y-%m-%d') as tomorrow");
    today = d.today;
    tomorrow = d.tomorrow;
});

after(async () => {
    if (conn) await conn.end();
    if (app) await app.stop();
});

const base = { amount: '1000', memo: '트리거 시험', category_no: '1', payment_no: '1' };

test('내일 날짜로 등록하면 트리거가 막고 400', async () => {
    const r = await h.post(app.url + '/create', { ...base, spent_date: tomorrow });
    assert.equal(r.status, 400);
    assert.match(r.body, new RegExp(MESSAGE));
});

test('내일 날짜로 수정해도 막히고 원래 날짜가 남는다', async () => {
    const r = await h.post(app.url + '/update', { ...base, id: '1', spent_date: tomorrow });
    assert.equal(r.status, 400);
    assert.match(r.body, new RegExp(MESSAGE));
    const [[row]] = await conn.query('select spent_date from expense where id = 1');
    assert.equal(row.spent_date, '2026-09-01');
});

test('오늘 날짜는 등록된다', async () => {
    const r = await h.post(app.url + '/create', { ...base, spent_date: today });
    assert.equal(r.status, 302);
});

test('SQL 로 직접 넣어도 SQLSTATE 45000', async () => {
    await assert.rejects(
        conn.query('insert into expense (category_no, payment_no, amount, spent_date) values (1, 1, 1000, ?)', [tomorrow]),
        (e) => e.sqlState === '45000' && e.sqlMessage === MESSAGE);
});
