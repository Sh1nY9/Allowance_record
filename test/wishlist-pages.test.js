// 발표 「더 해 보고 싶은 것」: 월별 통계, 예산 설정
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_wp';
const PORT = 3106;
let app;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (app) await app.stop();
});

test('월별 통계: 9월 10회 41,100원 평균 4,110원', async () => {
    const r = await h.get(app.url + '/monthly');
    assert.equal(r.status, 200);
    assert.ok(h.hasRow(r.body, ['2026-09', '10회', '41,100원', '4,110원']));
});

test('월 × 카테고리 표: 9월 줄에 카테고리 순서대로 합계', async () => {
    const { body } = await h.get(app.url + '/monthly');
    assert.ok(h.hasRow(body, ['달', '식비', '교통', '문구·학용품', '취미·여가', '기타']));
    assert.ok(h.hasRow(body, ['2026-09', '17,200원', '2,900원', '1,500원', '17,500원', '2,000원']));
});

test('예산 화면: 카테고리마다 입력칸', async () => {
    const r = await h.get(app.url + '/budget?month=2026-09');
    assert.equal(r.status, 200);
    assert.equal((r.body.match(/name="amount_\d+"/g) || []).length, 5);
});

test('예산을 저장하면 예산 대비 지출이 보이고 초과한 줄이 표시된다', async () => {
    const saved = await h.post(app.url + '/budget', {
        month: '2026-09', amount_1: '15000', amount_2: '', amount_3: '', amount_4: '20000', amount_5: ''
    });
    assert.equal(saved.status, 302);
    assert.equal(saved.location, '/budget?month=2026-09');
    const { body } = await h.get(app.url + '/budget?month=2026-09');
    assert.ok(h.hasRow(body, ['식비', '15,000원', '17,200원', '-2,200원', '114.7%']));
    assert.ok(h.hasRow(body, ['취미·여가', '20,000원', '17,500원', '2,500원', '87.5%']));
    assert.match(body, /<tr class="over">/);
    assert.match(body, /name="amount_1" value="15000"/);
});

test('잘못된 달은 500 이 아니라 기본 달로 보여 준다', async () => {
    for (const path of ['/monthly?month=abc', '/budget?month=2026-13', '/budget?month=', '/budget?month=abc', '/budget']) {
        const r = await h.get(app.url + path);
        assert.equal(r.status, 200, path);
    }
    const { body } = await h.get(app.url + '/budget?month=2026-13');
    assert.match(body, /value="2026-09"/);
});

test('잘못된 달로 저장하면 400', async () => {
    const r = await h.post(app.url + '/budget', { month: '2026-13', amount_1: '1000' });
    assert.equal(r.status, 400);
});
