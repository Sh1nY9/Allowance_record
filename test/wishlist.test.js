// 발표 「더 해 보고 싶은 것」: 천 단위 쉼표, 연결 풀
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_wish';
const PORT = 3102;
let app;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (app) await app.stop();
});

test('금액에 천 단위 쉼표가 붙는다', async () => {
    const stats = (await h.get(app.url + '/stats')).body;
    assert.equal(h.card(stats, '총 지출 (기간 기준)'), '41,100원');
    assert.ok(h.hasRow(stats, ['간편결제', '3회', '20,700원']));
    assert.ok(h.hasRow(stats, ['취미·여가', '2회', '17,500원', '8,750원']));
    const list = (await h.get(app.url + '/')).body;
    assert.ok(h.hasRow(list, ['2026-09-01', '식비', '체크카드', '4,500원', '점심 김밥과 라면']));
    assert.match((await h.get(app.url + '/1')).body, /4,500원/);
    assert.match((await h.get(app.url + '/delete/1')).body, /4,500원/);
});

test('DB 가 연결을 끊어도 다음 요청은 새 연결로 처리된다', async () => {
    const conn = await h.rootConn(DB);
    const [appConns] = await conn.query(
        'select id from information_schema.processlist where db = ? and id <> connection_id()', [DB]);
    assert.ok(appConns.length > 0);
    for (const c of appConns) {
        await conn.query('kill ?', [c.id]);
    }
    await conn.end();
    await new Promise((r) => setTimeout(r, 300));
    const r = await h.get(app.url + '/');
    assert.equal(r.status, 200);
});
