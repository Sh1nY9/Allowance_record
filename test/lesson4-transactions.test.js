// 4회 트랜잭션: 예산 복사(전체 ROLLBACK), 일괄 저장(SAVEPOINT 부분 취소), 카테고리 합치기
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_l4';
const PORT = 3108;
let app;
let conn;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
    conn = await h.rootConn(DB);
});

after(async () => {
    if (conn) await conn.end();
    if (app) await app.stop();
});

beforeEach(async () => {
    await conn.query('delete from budget');
});

async function budgets(month) {
    const [rows] = await conn.query(
        'select category_no, amount from budget where month = ? order by category_no', [month]);
    return Object.fromEntries(rows.map((r) => [r.category_no, r.amount]));
}

test('예산 복사: 지난달 예산이 없으면 ROLLBACK, 이번 달 예산이 그대로 남는다', async () => {
    await conn.query("insert into budget values (1, '2026-11-01', 1000)");
    const r = await h.post(app.url + '/budget/copy', { month: '2026-11' });
    assert.equal(r.status, 400);
    assert.match(r.body, /지난달 예산이 없어 복사하지 않았습니다/);
    assert.deepEqual(await budgets('2026-11-01'), { 1: 1000 });
});

test('예산 복사: 지난달 예산으로 이번 달을 바꾼다', async () => {
    await conn.query("insert into budget values (1, '2026-11-01', 1000), (1, '2026-10-01', 8000), (4, '2026-10-01', 20000)");
    const r = await h.post(app.url + '/budget/copy', { month: '2026-11' });
    assert.equal(r.status, 302);
    assert.equal(r.location, '/budget?month=2026-11');
    assert.deepEqual(await budgets('2026-11-01'), { 1: 8000, 4: 20000 });
});

test('일괄 저장: 잘못된 줄만 SAVEPOINT 로 되돌리고 나머지는 저장', async () => {
    await conn.query("insert into budget values (1, '2026-09-01', 10000), (2, '2026-09-01', 3000), (5, '2026-09-01', 700)");
    const r = await h.post(app.url + '/budget', {
        month: '2026-09', amount_1: '12000', amount_2: '-5', amount_3: '99999999999', amount_4: '', amount_5: 'abc'
    });
    assert.equal(r.status, 200);
    assert.match(r.body, /저장하지 않은 줄:/);
    for (const name of ['교통', '문구·학용품', '기타']) {
        assert.match(r.body, new RegExp(name));
    }
    // 식비만 바뀌고, 교통·기타는 원래 예산이 살아 있고, 문구·학용품은 여전히 없다
    assert.deepEqual(await budgets('2026-09-01'), { 1: 12000, 2: 3000, 5: 700 });
});

test('일괄 저장: 기존 예산이 있는 칸을 비우면 그 예산을 지운다', async () => {
    await conn.query("insert into budget values (1, '2026-09-01', 10000), (2, '2026-09-01', 3000)");
    const r = await h.post(app.url + '/budget', {
        month: '2026-09', amount_1: '', amount_2: '3000', amount_3: '', amount_4: '', amount_5: ''
    });
    assert.equal(r.status, 302);
    assert.deepEqual(await budgets('2026-09-01'), { 2: 3000 });
});

test('카테고리 합치기: 기타를 식비로, 지출·예산 합계는 그대로', async () => {
    await conn.query("insert into budget values (1, '2026-09-01', 10000), (5, '2026-09-01', 700), (5, '2026-10-01', 300)");
    const r = await h.post(app.url + '/category/merge', { from: '5', to: '1' });
    assert.equal(r.status, 302);
    assert.equal(r.location, '/category');
    const [[sum]] = await conn.query('select sum(amount) as total, sum(category_no = 5) as left5, sum(category_no = 1) as n1 from expense');
    assert.equal(Number(sum.total), 41100);
    assert.equal(Number(sum.left5), 0);
    assert.equal(Number(sum.n1), 5);
    assert.deepEqual(await budgets('2026-09-01'), { 1: 10700 });
    assert.deepEqual(await budgets('2026-10-01'), { 1: 300 });
    const [cats] = await conn.query('select id from category where id = 5');
    assert.equal(cats.length, 0);
});

test('카테고리 합치기: 중간에 실패하면 앞에서 옮긴 지출까지 되돌린다', async () => {
    await conn.query("insert into budget values (1, '2026-10-01', 2147483000), (2, '2026-10-01', 1000)");
    const r = await h.post(app.url + '/category/merge', { from: '2', to: '1' });
    assert.equal(r.status, 400);
    const [[n]] = await conn.query('select count(*) as n from expense where category_no = 2');
    assert.equal(n.n, 2);
    const [cats] = await conn.query('select id from category where id = 2');
    assert.equal(cats.length, 1);
    assert.deepEqual(await budgets('2026-10-01'), { 1: 2147483000, 2: 1000 });
});

test('카테고리 합치기: 자기 자신이나 없는 번호는 400, 아무것도 안 바뀐다', async () => {
    for (const fields of [{ from: '1', to: '1' }, { from: '999', to: '1' }, { from: '1', to: '999' }, { from: '', to: '1' }]) {
        const r = await h.post(app.url + '/category/merge', fields);
        assert.equal(r.status, 400, JSON.stringify(fields));
    }
    const [[n]] = await conn.query('select count(*) as n from expense where category_no = 1');
    assert.equal(n.n, 5);
});

test('카테고리 관리 화면에 합치기 양식이 있다', async () => {
    const { body } = await h.get(app.url + '/category');
    assert.match(body, /action="\/category\/merge"/);
});
