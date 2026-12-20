// 2회 제약 조건과 참조 무결성: FK(RESTRICT·CASCADE), CHECK, UNIQUE, 카테고리 관리 화면
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const DB = 'allowance_t_l2';
const PORT = 3103;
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

async function categoryId(name) {
    const [rows] = await conn.query('select id from category where name = ?', [name]);
    return rows.length ? rows[0].id : null;
}

test('없는 카테고리 번호로 등록하면 FK 가 막고 400', async () => {
    const r = await h.post(app.url + '/create', { spent_date: '2026-09-20', amount: '1000', memo: '', category_no: '999', payment_no: '1' });
    assert.equal(r.status, 400);
    assert.match(r.body, /존재하지 않는 카테고리나 결제수단입니다/);
    assert.equal((await h.get(app.url + '/')).status, 200);
});

test('CHECK: 금액 0 인 지출, 0 원 예산, 1일이 아닌 달은 DB 가 거부한다(3819)', async () => {
    await assert.rejects(conn.query(
        "insert into expense (category_no, payment_no, amount, spent_date) values (1, 1, 0, '2026-09-20')"),
        (e) => e.errno === 3819);
    await assert.rejects(conn.query("insert into budget (category_no, month, amount) values (1, '2026-10-01', 0)"),
        (e) => e.errno === 3819);
    await assert.rejects(conn.query("insert into budget (category_no, month, amount) values (1, '2026-10-15', 1000)"),
        (e) => e.errno === 3819);
});

test('UNIQUE: 같은 이름의 카테고리는 DB 가 거부한다(1062)', async () => {
    await assert.rejects(conn.query("insert into category (name) values ('식비')"), (e) => e.errno === 1062);
});

test('카테고리 관리 화면에 두 목록이 나온다', async () => {
    const r = await h.get(app.url + '/category');
    assert.equal(r.status, 200);
    assert.match(r.body, /식비/);
    assert.match(r.body, /간편결제/);
});

// 카테고리 관리 화면의 삭제 양식 가운데 (종류, 번호) 의 것
function deleteForm(body, kind, id) {
    const forms = body.match(/<form action="\/category\/delete"[\s\S]*?<\/form>/g) || [];
    return forms.find((f) => f.includes(`name="kind" value="${kind}"`) && f.includes(`name="id" value="${id}"`));
}

test('지출이 있는 항목의 삭제 단추는 꺼져 있고, 없는 항목은 켜져 있다', async () => {
    await conn.query("insert into category (name) values ('빈 항목')");
    try {
        const empty = await categoryId('빈 항목');
        const { body } = await h.get(app.url + '/category');
        assert.match(deleteForm(body, 'category', 1), /<button[^>]*disabled/);
        assert.match(deleteForm(body, 'payment', 1), /<button[^>]*disabled/);
        assert.doesNotMatch(deleteForm(body, 'category', empty), /disabled/);
    } finally {
        await conn.query("delete from category where name = '빈 항목'");
    }
});

test('삭제와 합치기는 한 번 더 묻고, 화면에 설명 문장은 없다', async () => {
    const { body } = await h.get(app.url + '/category');
    assert.match(deleteForm(body, 'category', 1), /onsubmit="return confirm\(/);
    assert.match(body, /<form action="\/category\/merge"[^>]*onsubmit="return confirm\(/);
    assert.doesNotMatch(body, /외래키/);
});

test('RESTRICT: 지출이 있는 카테고리·결제수단은 지울 수 없다', async () => {
    const r = await h.post(app.url + '/category/delete', { kind: 'category', id: '1' });
    assert.equal(r.status, 400);
    assert.match(r.body, /삭제할 수 없습니다/);
    assert.equal(await categoryId('식비'), 1);
    const p = await h.post(app.url + '/category/delete', { kind: 'payment', id: '1' });
    assert.equal(p.status, 400);
});

test('CASCADE: 지출 없는 카테고리를 지우면 그 예산도 함께 사라진다', async () => {
    const added = await h.post(app.url + '/category/add', { kind: 'category', name: '시험분류' });
    assert.equal(added.status, 302);
    assert.equal(added.location, '/category');
    const id = await categoryId('시험분류');
    assert.ok(id);
    await conn.query("insert into budget (category_no, month, amount) values (?, '2026-10-01', 5000)", [id]);
    const deleted = await h.post(app.url + '/category/delete', { kind: 'category', id: String(id) });
    assert.equal(deleted.status, 302);
    assert.equal(await categoryId('시험분류'), null);
    const [[{ n }]] = await conn.query('select count(*) as n from budget where category_no = ?', [id]);
    assert.equal(n, 0);
});

test('이름 바꾸기', async () => {
    const r = await h.post(app.url + '/category/rename', { kind: 'payment', id: '2', name: '체크 카드' });
    assert.equal(r.status, 302);
    const [[row]] = await conn.query('select name from payment where id = 2');
    assert.equal(row.name, '체크 카드');
    const dup = await h.post(app.url + '/category/rename', { kind: 'payment', id: '2', name: '현금' });
    assert.equal(dup.status, 400);
    assert.match(dup.body, /이미 같은 이름이 있습니다/);
});

test('잘못된 이름·종류는 400 (500 이 아니다)', async () => {
    const dup = await h.post(app.url + '/category/add', { kind: 'category', name: '식비' });
    assert.equal(dup.status, 400);
    assert.match(dup.body, /이미 같은 이름이 있습니다/);
    const long = await h.post(app.url + '/category/add', { kind: 'category', name: '가'.repeat(21) });
    assert.equal(long.status, 400);
    assert.match(long.body, /이름 20자/);
    const empty = await h.post(app.url + '/category/add', { kind: 'category', name: '   ' });
    assert.equal(empty.status, 400);
    const kind = await h.post(app.url + '/category/add', { kind: 'expense', name: '아무거나' });
    assert.equal(kind.status, 400);
});

test('메모가 50자를 넘으면 400, 안내는 메모 길이를 말한다 (1406)', async () => {
    const r = await h.post(app.url + '/create', { spent_date: '2026-09-20', amount: '1000', memo: '가'.repeat(51), category_no: '1', payment_no: '1' });
    assert.equal(r.status, 400);
    assert.match(r.body, /메모 50자/);
});

test('입력칸에 길이 제한(maxlength)이 있다: 메모 50, 이름 20', async () => {
    assert.match((await h.get(app.url + '/create')).body, /name="memo"[^>]*maxlength="50"/);
    assert.match((await h.get(app.url + '/update/1')).body, /name="memo"[^>]*maxlength="50"/);
    const { body } = await h.get(app.url + '/category');
    const names = body.match(/<input[^>]*name="name"[^>]*>/g) || [];
    assert.ok(names.length > 0);
    for (const input of names) {
        assert.match(input, /maxlength="20"/, input);
    }
});

test('이름의 태그는 모두 걷어 내고 저장한다 (<b> 같은 서식 태그도)', async () => {
    const r = await h.post(app.url + '/category/add', { kind: 'category', name: '<b>굵게</b>' });
    assert.equal(r.status, 302);
    const [rows] = await conn.query("select name from category where name like '%굵게%'");
    assert.deepEqual(rows.map((x) => x.name), ['굵게']);
});

test('이름의 스크립트 태그는 걷어 내고 저장한다', async () => {
    const r = await h.post(app.url + '/category/add', { kind: 'category', name: '<script>alert(1)</script>간식' });
    assert.equal(r.status, 302);
    const [rows] = await conn.query("select name from category where name like '%간식%'");
    assert.equal(rows.length, 1);
    assert.doesNotMatch(rows[0].name, /<script/i);
});

test('FK 를 걸자 payment_no 에 인덱스가 자동으로 생겼다', async () => {
    // (category_no 의 자동 인덱스는 5회 인덱스 단계에서 복합 인덱스로 바뀐다: lesson5-indexes)
    const [idx] = await conn.query('show index from expense');
    assert.ok(idx.some((i) => i.Key_name === 'fk_expense_payment' && i.Column_name === 'payment_no'));
});
