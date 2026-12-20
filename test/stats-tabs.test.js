// 소비 통계 한 화면 안의 탭: 분류별(원래 화면) · 주별 · 월별 · 요일별, 그리고 화면 틀(메뉴)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_st';
const PORT = 3110;
let app;

before(async () => {
    h.setupDb(DB, 'all');
    app = await h.startApp(DB, PORT);
});

after(async () => {
    if (app) await app.stop();
});

test('소비 통계에 탭 넷이 있고, 탭을 고르지 않으면 분류별(원래 화면)', async () => {
    const { body } = await h.get(app.url + '/stats');
    for (const [view, name] of [['', '분류별'], ['?view=week', '주별'], ['?view=month', '월별'], ['?view=weekday', '요일별']]) {
        assert.match(body, new RegExp(`<a href="/stats${view.replace('?', '\\?')}"[^>]*>${name}</a>`), name);
    }
    assert.match(body, /<a href="\/stats" aria-current="page"[^>]*>분류별<\/a>/);
    assert.ok(h.hasRow(body, ['식비', '4회', '17,200원', '4,300원']));
});

test('주별: 월요일 ~ 일요일, 최근 주가 위', async () => {
    const { status, body } = await h.get(app.url + '/stats?view=week');
    assert.equal(status, 200);
    assert.match(body, /<a href="\/stats\?view=week" aria-current="page"[^>]*>주별<\/a>/);
    assert.ok(h.hasRow(body, ['2026-08-31 ~ 09-06', '5회', '22,650원', '4,530원']));
    assert.ok(h.hasRow(body, ['2026-09-07 ~ 09-13', '4회', '14,950원', '3,738원']));
    assert.ok(h.hasRow(body, ['2026-09-14 ~ 09-20', '1회', '3,500원', '3,500원']));
    assert.ok(body.indexOf('2026-09-14 ~') < body.indexOf('2026-08-31 ~'));
});

test('월별: 9월 10회 41,100원 평균 4,110원', async () => {
    const { status, body } = await h.get(app.url + '/stats?view=month');
    assert.equal(status, 200);
    assert.ok(h.hasRow(body, ['2026-09', '10회', '41,100원', '4,110원']));
});

test('월별의 달 × 카테고리 표: 9월 줄에 카테고리 순서대로 합계', async () => {
    const { body } = await h.get(app.url + '/stats?view=month');
    assert.ok(h.hasRow(body, ['달', '식비', '교통', '문구·학용품', '취미·여가', '기타']));
    assert.ok(h.hasRow(body, ['2026-09', '17,200원', '2,900원', '1,500원', '17,500원', '2,000원']));
});

test('요일별: 월요일부터 일곱 줄, 안 쓴 요일은 0회', async () => {
    const { status, body } = await h.get(app.url + '/stats?view=weekday');
    assert.equal(status, 200);
    assert.ok(h.hasRow(body, ['월', '0회', '0원', '-']));
    assert.ok(h.hasRow(body, ['화', '4회', '15,450원', '3,863원']));
    assert.ok(h.hasRow(body, ['일', '1회', '12,000원', '12,000원']));
    assert.ok(body.indexOf('>월<') < body.indexOf('>일<'));
});

test('모르는 탭 이름은 분류별로 보여 준다', async () => {
    const { status, body } = await h.get(app.url + '/stats?view=abc');
    assert.equal(status, 200);
    assert.ok(h.hasRow(body, ['식비', '4회', '17,200원', '4,300원']));
});

test('월별 통계는 메뉴에서 빠지고 소비 통계 안으로 들어갔다 (/monthly 는 404)', async () => {
    const { body } = await h.get(app.url + '/');
    assert.doesNotMatch(body, /href="\/monthly"/);
    assert.equal((await h.get(app.url + '/monthly')).status, 404);
});

test('메뉴는 지금 보고 있는 화면에 aria-current 를 단다', async () => {
    for (const [path, href, name] of [['/', '/', '지출 목록'], ['/stats?view=week', '/stats', '소비 통계'],
        ['/category', '/category', '카테고리 관리'], ['/budget?month=2026-09', '/budget', '예산']]) {
        const { body } = await h.get(app.url + path);
        const current = body.match(/<a href="[^"]*" aria-current="page"[^>]*>[^<]*<\/a>/g) || [];
        assert.ok(current.includes(`<a href="${href}" aria-current="page">${name}</a>`), path + ' ' + current);
    }
});

test('머리말 설명 문장이 없다', async () => {
    const { body } = await h.get(app.url + '/');
    assert.doesNotMatch(body, /용돈 지출을 카테고리·결제수단과 함께 기록하고 통계로 확인해요/);
});
