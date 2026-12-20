// 기준선: 수행평가 판(v1)이 발표 때 화면과 같은 수치를 내는가, 원본 기능이 그대로 도는가.
// (금액 표기는 업그레이드의 천 단위 쉼표를 따른다. 숫자 자체는 발표 화면 그대로.)
// 수행평가 시드 위에 v2 마이그레이션을 모두 얹은 DB 에서 돈다: 업그레이드한 앱이 원본 수치·기능을 지키는지 본다.
// (수행평가 판 그 자체는 첫 커밋에 있고, scripts/db.sh setup <db> v1 로 그 DB 를 만들 수 있다.)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_v1';
const PORT = 3101;
let app;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (app) await app.stop();
});

test('소비 통계 카드가 발표 수치와 같다', async () => {
    const r = await h.get(app.url + '/stats');
    assert.equal(r.status, 200);
    assert.equal(h.card(r.body, '총 지출 (기간 기준)'), '41,100원');
    assert.equal(h.card(r.body, '지출 횟수'), '10회');
    assert.equal(h.card(r.body, '가장 많이 쓴 결제수단'), '간편결제');
});

test('결제수단별 표가 발표 수치와 같다', async () => {
    const { body } = await h.get(app.url + '/stats');
    assert.ok(h.hasRow(body, ['간편결제', '3회', '20,700원']));
    assert.ok(h.hasRow(body, ['체크카드', '4회', '13,400원']));
    assert.ok(h.hasRow(body, ['현금', '3회', '7,000원']));
});

test('카테고리별 표가 발표 수치와 같다', async () => {
    const { body } = await h.get(app.url + '/stats');
    assert.ok(h.hasRow(body, ['취미·여가', '2회', '17,500원', '8,750원']));
    assert.ok(h.hasRow(body, ['식비', '4회', '17,200원', '4,300원']));
    assert.ok(h.hasRow(body, ['교통', '2회', '2,900원', '1,450원']));
    assert.ok(h.hasRow(body, ['기타', '1회', '2,000원', '2,000원']));
    assert.ok(h.hasRow(body, ['문구·학용품', '1회', '1,500원', '1,500원']));
});

test('목록은 최근 날짜가 먼저, 같은 날은 나중 등록이 먼저', async () => {
    const { status, body } = await h.get(app.url + '/');
    assert.equal(status, 200);
    const data = h.rows(body).slice(1);
    assert.deepEqual(data[0], ['2026-09-15', '식비', '현금', '3,500원', '점심 우동']);
    const bus = data.findIndex((r) => r[4] === '버스 하교');
    const tteok = data.findIndex((r) => r[4] === '저녁 떡볶이');
    assert.ok(bus >= 0 && tteok >= 0 && bus < tteok);
});

test('원본 화면이 모두 열린다', async () => {
    for (const path of ['/create', '/search', '/stats', '/update/1', '/delete/1', '/1']) {
        const r = await h.get(app.url + path);
        assert.equal(r.status, 200, path);
    }
    assert.equal((await h.get(app.url + '/999')).status, 404);
});

test('등록 → 수정 → 삭제', async () => {
    const fields = { spent_date: '2026-09-20', amount: '3000', memo: '시험 등록', category_no: '1', payment_no: '1' };
    const created = await h.post(app.url + '/create', fields);
    assert.equal(created.status, 302);
    assert.match((await h.get(app.url + '/')).body, /시험 등록/);

    const conn = await h.rootConn(DB);
    const [[row]] = await conn.query("select id from expense where memo = '시험 등록'");
    await conn.end();

    const updated = await h.post(app.url + '/update', { ...fields, id: String(row.id), amount: '3500' });
    assert.equal(updated.status, 302);
    assert.equal(updated.location, `/${row.id}`);
    assert.match((await h.get(app.url + `/${row.id}`)).body, /3,500원/);

    const deleted = await h.post(app.url + '/delete', { id: String(row.id) });
    assert.equal(deleted.status, 302);
    assert.doesNotMatch((await h.get(app.url + '/')).body, /시험 등록/);
});

test('금액 0 은 앱이 400 으로 막는다', async () => {
    const r = await h.post(app.url + '/create', { spent_date: '2026-09-20', amount: '0', memo: '', category_no: '1', payment_no: '1' });
    assert.equal(r.status, 400);
});

test('메모로 조회하면 버스 두 건', async () => {
    const { body } = await h.get(app.url + '/search?memo=' + encodeURIComponent('버스'));
    const data = h.rows(body).slice(1);
    assert.equal(data.length, 2);
});
