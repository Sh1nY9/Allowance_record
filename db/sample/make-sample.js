// 화면·보고서용 표본: 수행평가 시드(9월) 뒤에 2026년 10~11월 지출과 예산을 만든다.
//   node db/sample/make-sample.js > db/sample/sample.sql
// 같은 씨앗에서 시작하는 의사 난수라 몇 번을 돌려도 같은 파일이 나온다.
//   - 10·11월 모두 식비와 취미·여가는 예산을 넘고, 나머지는 넘지 않는다.
//   - 11월에는 문구·학용품을 한 번도 쓰지 않는다(자동 분석 카드 3, 5).
//   - 카테고리 평균의 2배를 넘는 큰 지출이 달마다 하나씩 있다(자동 분석 카드 2).

let seed = 20261220;
function rand() {
    // xorshift32
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
}
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (lo, hi) => lo + Math.floor(rand() * ((hi - lo) / 100 + 1)) * 100;

// [카테고리, 메모, 최소, 최대, 결제수단 후보, 가중치]  결제수단: 1 현금, 2 체크카드, 3 간편결제
const templates = [
    [1, '점심 김밥', 3000, 4500, [1, 2], 5],
    [1, '편의점 간식', 1500, 3500, [2, 3], 6],
    [1, '저녁 떡볶이', 4000, 6500, [1, 2], 3],
    [1, '카페 음료', 3500, 5500, [2, 3], 3],
    [1, '학교 매점', 1000, 2500, [1], 4],
    [2, '버스 등교', 1450, 1450, [2], 6],
    [2, '버스 하교', 1450, 1450, [2], 5],
    [2, '지하철', 1550, 1550, [2], 2],
    [3, '볼펜 구입', 1000, 2000, [1], 1],
    [3, '공책', 1500, 3000, [1, 2], 1],
    [3, '프린트', 500, 1500, [1], 1],
    [4, '웹툰 결제', 3000, 6000, [3], 3],
    [4, '친구와 영화', 11000, 14000, [3], 1],
    [4, '노래방', 5000, 8000, [1, 3], 2],
    [4, '게임 아이템', 5500, 10000, [3], 1],
    [5, '반 모금', 2000, 5000, [1], 1],
    [5, '선물', 8000, 15000, [2, 3], 1],
    [5, '시내 버스카드 충전', 10000, 10000, [2], 1]
];

function pickTemplate(month) {
    const usable = templates.filter((t) => !(month === 11 && t[0] === 3));
    const total = usable.reduce((s, t) => s + t[5], 0);
    let r = rand() * total;
    for (const t of usable) {
        r -= t[5];
        if (r < 0) return t;
    }
    return usable[usable.length - 1];
}

const daysIn = { 10: 31, 11: 30 };
const expenses = [];
for (const month of [10, 11]) {
    for (let i = 0; i < 30; i++) {
        const t = pickTemplate(month);
        const day = 1 + Math.floor(rand() * daysIn[month]);
        expenses.push({
            date: `2026-${month}-${String(day).padStart(2, '0')}`,
            category: t[0], payment: pick(t[4]), amount: between(t[2], t[3]), memo: t[1]
        });
    }
}
// 달마다 큰 지출 하나 (같은 카테고리 평균의 2배를 넘는다)
expenses.push({ date: '2026-10-18', category: 4, payment: 3, amount: 45000, memo: '콘서트 티켓' });
expenses.push({ date: '2026-11-22', category: 5, payment: 2, amount: 59000, memo: '운동화' });
expenses.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

// 예산: 식비·취미·여가는 지출의 80 % 쯤(넘게), 나머지는 130 % 쯤(안 넘게), 천 원 단위
const budgets = [];
for (const month of [10, 11]) {
    for (let category = 1; category <= 5; category++) {
        const spent = expenses
            .filter((e) => e.category === category && e.date.startsWith(`2026-${month}-`))
            .reduce((s, e) => s + e.amount, 0);
        const over = category === 1 || category === 4;
        let amount = Math.round(spent * (over ? 0.8 : 1.3) / 1000) * 1000;
        if (amount <= 0) amount = 5000;
        if (!over && amount <= spent) amount = (Math.floor(spent / 1000) + 1) * 1000;
        budgets.push({ category, month: `2026-${month}-01`, amount });
    }
}

const q = (s) => `'${s.replaceAll("'", "''")}'`;
let sql = '-- 표본 데이터: node db/sample/make-sample.js 로 만든 파일이다. 손으로 고치지 않는다.\n';
sql += 'INSERT INTO expense (category_no, payment_no, amount, memo, spent_date) VALUES\n';
sql += expenses.map((e) => `    (${e.category}, ${e.payment}, ${e.amount}, ${q(e.memo)}, ${q(e.date)})`).join(',\n') + ';\n\n';
sql += 'INSERT INTO budget (category_no, month, amount) VALUES\n';
sql += budgets.map((b) => `    (${b.category}, ${q(b.month)}, ${b.amount})`).join(',\n') + ';\n';
process.stdout.write(sql);
