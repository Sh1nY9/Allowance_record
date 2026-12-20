// [생성형 AI 활용]
// [추가 학습/변경] 9. makeOptions · makeList
//   배열을 for로 한 칸씩 돌며 result +=로 HTML을 이어 붙이고 돌려준다. 선택 목록과 지출 표가 여러
//   화면에서 반복되어 함수로 묶었고, 수업의 문자열 이어 붙이기와 같은 방식이다.
//   결과: id가 선택값과 같은 항목에 selected가 붙어, 수정 화면을 열면 기존 값이 미리 선택된다.
//   makeList는 결과가 없으면 안내 문장을 보여 준다.
// [업그레이드] 천 단위 쉼표 (발표 「더 해 보고 싶은 것」)
//   금액을 보여 주는 곳은 모두 이 함수를 거친다. 41100 → 41,100원
function won(amount) {
    return Number(amount).toLocaleString('ko-KR') + '원';
}
// SQL 원문을 화면에 그대로 보이기 위해 < > & 를 바꾼다
function escapeHtml(text) {
    return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
function makeOptions(rows, selected, emptyText) {
    let result = '';
    if (emptyText) {
        result += `<option value="">${emptyText}</option>`;
    }
    for (let i = 0; i < rows.length; i++) {
        result += `
            <option value="${rows[i].id}"
                ${rows[i].id == selected ? 'selected' : ''}>
                ${rows[i].name}
            </option>
        `;
    }
    return result;
}
// [생성형 AI 활용]
// [추가 학습/변경] 9. makeOptions · makeList
//   배열을 for로 한 칸씩 돌며 result +=로 HTML을 이어 붙이고 돌려준다. 선택 목록과 지출 표가 여러
//   화면에서 반복되어 함수로 묶었고, 수업의 문자열 이어 붙이기와 같은 방식이다.
//   결과: id가 선택값과 같은 항목에 selected가 붙어, 수정 화면을 열면 기존 값이 미리 선택된다.
//   makeList는 결과가 없으면 안내 문장을 보여 준다.
function makeList(expenses) {
    if (expenses.length === 0) {
        return '<p class="empty">조건에 맞는 지출이 없습니다.</p>';
    }
    let result = `<div class="table-wrap"><table>
        <tr><th>날짜</th><th>카테고리</th><th>결제수단</th><th class="num">금액</th><th>메모</th></tr>`;
    for (let i = 0; i < expenses.length; i++) {
        result += `
            <tr>
                <td><a href="/${expenses[i].id}">${expenses[i].spent_date}</a></td>
                <td><span class="badge">${expenses[i].category}</span></td>
                <td><span class="badge pay">${expenses[i].payment}</span></td>
                <td class="num">${won(expenses[i].amount)}</td>
                <td>${expenses[i].memo ?? ''}</td>
            </tr>
        `;
    }
    result += '</table></div>';
    return result;
}

// [업그레이드] 소비 통계의 탭. active 는 '' (분류별) | 'week' | 'month' | 'weekday'
const statsTabs = [['', '분류별'], ['week', '주별'], ['month', '월별'], ['weekday', '요일별']];
function statsHead(active) {
    let tabs = '';
    for (let i = 0; i < statsTabs.length; i++) {
        const [view, name] = statsTabs[i];
        const href = view === '' ? '/stats' : '/stats?view=' + view;
        tabs += `<a href="${href}"${view === active ? ' aria-current="page"' : ''}>${name}</a>`;
    }
    return `<h2>소비 통계</h2><nav class="tabs">${tabs}</nav>`;
}
// 횟수 · 합계 · 평균 · 막대 한 줄씩. 막대는 가장 큰 합계를 100% 로 본다.
function barRows(rows, label) {
    let max = 0;
    for (let i = 0; i < rows.length; i++) {
        max = Math.max(max, Number(rows[i].total));
    }
    let result = '';
    for (let i = 0; i < rows.length; i++) {
        const rate = max > 0 ? Number(rows[i].total) / max * 100 : 0;
        result += `<tr>
            <td>${label(rows[i])}</td>
            <td class="num">${rows[i].cnt}회</td>
            <td class="num">${won(rows[i].total)}</td>
            <td class="num">${rows[i].average === null ? '-' : won(rows[i].average)}</td>
            <td class="bar-cell"><div class="bar" style="width: ${rate}%"></div></td>
        </tr>`;
    }
    return result;
}

// [생성형 AI 활용]
module.exports = {
    html(menu, body) {
        return `
            <!DOCTYPE html>
            <html lang="ko">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <title>소비 통계 가계부</title>
                <style>
                    :root {
                        --bg: #f4f5f7;
                        --surface: #ffffff;
                        --ink: #111827;
                        --muted: #6b7280;
                        --line: #e5e7eb;
                        --soft: #f9fafb;
                        --accent: #4f46e5;
                        --accent-ink: #3730a3;
                        --accent-soft: #eef2ff;
                        --danger: #dc2626;
                        --danger-soft: #fef2f2;
                    }
                    * {
                        box-sizing: border-box;
                    }
                    body {
                        margin: 0;
                        font-family: "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Segoe UI", sans-serif;
                        font-size: 15px;
                        line-height: 1.55;
                        background: var(--bg);
                        color: var(--ink);
                        -webkit-font-smoothing: antialiased;
                    }
                    a {
                        color: var(--accent-ink);
                        text-decoration: none;
                    }
                    a:hover {
                        text-decoration: underline;
                    }
                    /* 위쪽 막대: 이름 + 메뉴 */
                    .topbar {
                        position: sticky;
                        top: 0;
                        z-index: 10;
                        background: var(--surface);
                        border-bottom: 1px solid var(--line);
                    }
                    .topbar-inner {
                        display: flex;
                        align-items: stretch;
                        gap: 28px;
                        width: 1080px;
                        max-width: 100%;
                        height: 60px;
                        margin: 0 auto;
                        padding: 0 20px;
                    }
                    .brand {
                        display: flex;
                        align-items: center;
                        gap: 9px;
                        color: var(--ink);
                        font-size: 17px;
                        font-weight: 800;
                        letter-spacing: -0.02em;
                        white-space: nowrap;
                    }
                    .brand::before {
                        content: '';
                        width: 12px;
                        height: 12px;
                        border-radius: 4px;
                        background: var(--accent);
                    }
                    .brand:hover {
                        text-decoration: none;
                    }
                    .menu {
                        display: flex;
                        align-items: stretch;
                        gap: 2px;
                        overflow-x: auto;
                    }
                    .menu a {
                        display: flex;
                        align-items: center;
                        padding: 0 12px;
                        border-bottom: 2px solid transparent;
                        color: var(--muted);
                        font-size: 14px;
                        font-weight: 600;
                        white-space: nowrap;
                    }
                    .menu a:hover {
                        color: var(--ink);
                        text-decoration: none;
                    }
                    .menu a[aria-current="page"] {
                        color: var(--accent-ink);
                        border-bottom-color: var(--accent);
                    }
                    .menu .sep {
                        width: 1px;
                        margin: 18px 8px;
                        background: var(--line);
                    }
                    /* 본문 */
                    .wrap {
                        width: 1080px;
                        max-width: 100%;
                        margin: 28px auto 48px;
                        padding: 0 20px;
                    }
                    .body {
                        display: block;
                        min-width: 0;
                        padding: 28px 32px 32px;
                        background: var(--surface);
                        border: 1px solid var(--line);
                        border-radius: 14px;
                    }
                    .body h2 {
                        margin: 0 0 20px;
                        font-size: 22px;
                        letter-spacing: -0.02em;
                    }
                    .body h3 {
                        margin: 32px 0 12px;
                        font-size: 16px;
                    }
                    /* 표 */
                    .table-wrap {
                        overflow-x: auto;
                        border: 1px solid var(--line);
                        border-radius: 10px;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                        font-size: 14px;
                    }
                    th {
                        text-align: left;
                        font-size: 12.5px;
                        font-weight: 600;
                        color: var(--muted);
                        background: var(--soft);
                    }
                    th, td {
                        padding: 10px 14px;
                        border-bottom: 1px solid var(--line);
                        white-space: nowrap;
                    }
                    tr:last-child td {
                        border-bottom: none;
                    }
                    td:last-child {
                        white-space: normal;
                    }
                    tr:hover td {
                        background: #fafafa;
                    }
                    .num {
                        text-align: right;
                        font-variant-numeric: tabular-nums;
                    }
                    td.num {
                        font-weight: 600;
                    }
                    .badge {
                        display: inline-block;
                        padding: 2px 9px;
                        border-radius: 6px;
                        background: #f3f4f6;
                        color: #374151;
                        font-size: 12.5px;
                        font-weight: 600;
                    }
                    .badge.pay {
                        background: var(--accent-soft);
                        color: var(--accent-ink);
                    }
                    .empty {
                        padding: 28px 0;
                        color: var(--muted);
                        text-align: center;
                    }
                    .bar {
                        height: 8px;
                        min-width: 3px;
                        border-radius: 999px;
                        background: var(--accent);
                    }
                    .bar-cell {
                        width: 35%;
                    }
                    tr.over td {
                        background: var(--danger-soft);
                    }
                    tr.over td.num {
                        color: var(--danger);
                    }
                    .bar.over {
                        background: var(--danger);
                    }
                    /* 입력 */
                    form label {
                        display: block;
                        margin-bottom: 16px;
                        color: #374151;
                        font-size: 13px;
                        font-weight: 600;
                    }
                    input[type=text], input[type=number], input[type=date], input[type=month], select {
                        display: block;
                        width: 100%;
                        max-width: 420px;
                        height: 40px;
                        margin-top: 6px;
                        padding: 0 12px;
                        border: 1px solid #d1d5db;
                        border-radius: 8px;
                        background: #fff;
                        color: var(--ink);
                        font-family: inherit;
                        font-size: 15px;
                    }
                    input:focus, select:focus {
                        outline: none;
                        border-color: var(--accent);
                        box-shadow: 0 0 0 3px var(--accent-soft);
                    }
                    button {
                        height: 40px;
                        padding: 0 18px;
                        border: 1px solid transparent;
                        border-radius: 8px;
                        background: var(--accent);
                        color: #fff;
                        font-family: inherit;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                    }
                    button:hover {
                        background: var(--accent-ink);
                    }
                    button.ghost {
                        background: #fff;
                        border-color: #d1d5db;
                        color: var(--ink);
                    }
                    button.ghost:hover {
                        background: var(--soft);
                    }
                    button.danger {
                        background: var(--danger);
                    }
                    button.danger:hover {
                        background: #b91c1c;
                    }
                    button.danger.ghost {
                        background: #fff;
                        border-color: #fecaca;
                        color: var(--danger);
                    }
                    button.danger.ghost:hover {
                        background: var(--danger-soft);
                    }
                    button:disabled, button:disabled:hover,
                    button.ghost:disabled, button.danger:disabled, button.danger.ghost:disabled, button.danger.ghost:disabled:hover {
                        background: #f3f4f6;
                        border-color: var(--line);
                        color: #9ca3af;
                        cursor: not-allowed;
                    }
                    .row {
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        gap: 8px;
                    }
                    .row input {
                        flex: 1 1 150px;
                        width: auto;
                        max-width: 200px;
                        margin-top: 0;
                    }
                    .inline {
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        gap: 8px;
                        margin: 0;
                    }
                    .inline input, .inline select {
                        width: auto;
                        max-width: 200px;
                        margin-top: 0;
                    }
                    .body > form.inline {
                        margin-bottom: 24px;
                    }
                    .filter {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        column-gap: 20px;
                        margin-bottom: 24px;
                        padding: 20px 20px 22px;
                        background: var(--soft);
                        border: 1px solid var(--line);
                        border-radius: 12px;
                    }
                    .filter label {
                        margin-bottom: 10px;
                    }
                    .filter input[type=text], .filter input[type=number], .filter select {
                        max-width: none;
                    }
                    .filter label.wide {
                        grid-column: 1 / -1;
                    }
                    .filter button {
                        grid-column: 1 / -1;
                        justify-self: start;
                        margin-top: 6px;
                    }
                    /* 소비 통계의 탭 */
                    .tabs {
                        display: inline-flex;
                        gap: 4px;
                        margin-bottom: 22px;
                        padding: 4px;
                        border-radius: 10px;
                        background: #f3f4f6;
                    }
                    .tabs a {
                        padding: 7px 16px;
                        border-radius: 7px;
                        color: var(--muted);
                        font-size: 14px;
                        font-weight: 600;
                    }
                    .tabs a:hover {
                        color: var(--ink);
                        text-decoration: none;
                    }
                    .tabs a[aria-current="page"] {
                        background: #fff;
                        color: var(--ink);
                        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
                    }
                    .cards {
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 12px;
                        margin-bottom: 8px;
                    }
                    .card {
                        padding: 16px 18px;
                        border: 1px solid var(--line);
                        border-radius: 12px;
                    }
                    .card span {
                        display: block;
                        margin-bottom: 4px;
                        color: var(--muted);
                        font-size: 13px;
                    }
                    .card strong {
                        font-size: 24px;
                        letter-spacing: -0.02em;
                    }
                    .detail p {
                        margin: 0;
                        padding: 12px 0;
                        border-bottom: 1px solid var(--line);
                    }
                    .detail span {
                        display: inline-block;
                        width: 90px;
                        color: var(--muted);
                        font-size: 14px;
                    }
                    .notice {
                        margin: 0 0 18px;
                        padding: 12px 16px;
                        border: 1px solid #fecaca;
                        border-radius: 10px;
                        background: var(--danger-soft);
                        color: #991b1b;
                    }
                    .muted {
                        color: var(--muted);
                    }
                    /* 자동 분석 카드 */
                    .insight {
                        margin-bottom: 16px;
                        padding: 20px 22px;
                        border: 1px solid var(--line);
                        border-radius: 12px;
                    }
                    .insight h3 {
                        margin: 0 0 12px;
                    }
                    .insight h4 {
                        margin: 16px 0 8px;
                        color: var(--muted);
                        font-size: 14px;
                    }
                    pre.sql {
                        margin: 12px 0 0;
                        padding: 14px 16px;
                        border-radius: 8px;
                        background: #0f172a;
                        color: #e2e8f0;
                        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace;
                        font-size: 12.5px;
                        white-space: pre;
                        overflow-x: auto;
                    }
                    /* 카테고리 관리 */
                    .manage {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 20px;
                    }
                    .panel {
                        padding: 18px 20px;
                        border: 1px solid var(--line);
                        border-radius: 12px;
                    }
                    .body .panel h3 {
                        margin: 0 0 8px;
                        font-size: 15px;
                    }
                    .panel.merge {
                        margin-top: 20px;
                    }
                    .items {
                        margin: 0;
                        padding: 0;
                        list-style: none;
                    }
                    .items li {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        padding: 10px 0;
                        border-bottom: 1px solid var(--line);
                    }
                    .items li:last-child {
                        border-bottom: none;
                    }
                    .items form {
                        margin: 0;
                    }
                    .items .rename {
                        display: flex;
                        flex: 1;
                        gap: 6px;
                        min-width: 0;
                    }
                    .items input[type=text] {
                        flex: 1;
                        min-width: 0;
                        max-width: none;
                        height: 36px;
                        margin-top: 0;
                    }
                    .items button {
                        height: 36px;
                        padding: 0 12px;
                    }
                    .items .usage {
                        width: 9.5em;
                        color: var(--muted);
                        font-size: 12.5px;
                        text-align: right;
                        white-space: nowrap;
                    }
                    .arrow {
                        color: var(--muted);
                        font-weight: 700;
                    }
                    @media (max-width: 760px) {
                        .topbar-inner {
                            flex-direction: column;
                            gap: 0;
                            height: auto;
                            padding: 10px 16px 0;
                        }
                        .menu a {
                            padding: 12px 10px;
                        }
                        .wrap {
                            margin: 16px auto 32px;
                            padding: 0 12px;
                        }
                        .body {
                            padding: 18px;
                        }
                        .cards, .filter, .manage {
                            grid-template-columns: 1fr;
                        }
                    }
                </style>
            </head>
            <body>
                <header class="topbar">
                    <div class="topbar-inner">
                        <a class="brand" href="/">소비 통계 가계부</a>
                        <nav class="menu">${menu}</nav>
                    </div>
                </header>
                <div class="wrap">
                    <main class="body">
                        ${body}
                    </main>
                </div>
            </body>
            </html>
        `;
    },
    // 메뉴. 지금 보고 있는 화면(path)의 링크에 aria-current 를 단다.
    menu(id, path) {
        const items = [['/', '지출 목록'], ['/create', '지출 등록'], ['/search', '조건별 조회'], ['/stats', '소비 통계'],
            ['/budget', '예산'], ['/insights', '자동 분석'], ['/category', '카테고리 관리']];
        if (id) {
            items.push(null, [`/update/${id}`, '이 지출 수정'], [`/delete/${id}`, '이 지출 삭제']);
        }
        let result = '';
        for (let i = 0; i < items.length; i++) {
            if (items[i] === null) {
                result += '<span class="sep"></span>';
                continue;
            }
            const [href, name] = items[i];
            result += `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${name}</a>`;
        }
        return result;
    },
    // [생성형 AI 활용]
    list(expenses) {
        return `
            <h2>지출 목록</h2>
            ${makeList(expenses)}
        `;
    },
    create(categories, payments) {
        return `
            <h2>지출 등록</h2>
            <form action="/create" method="post">
                <label>날짜<input type="date" name="spent_date"></label>
                <label>금액(원)<input type="number" name="amount" placeholder="예: 4500"></label>
                <label>메모<input type="text" name="memo" maxlength="50" placeholder="무엇에 썼나요? (선택)"></label>
                <label>카테고리<select name="category_no">${makeOptions(categories, null, null)}</select></label>
                <label>결제수단<select name="payment_no">${makeOptions(payments, null, null)}</select></label>
                <button type="submit">저장</button>
            </form>
        `;
    },
    update(expense, categories, payments) {
        return `
            <h2>지출 수정</h2>
            <form action="/update" method="post">
                <input type="hidden" name="id" value="${expense.id}">
                <label>날짜<input type="date" name="spent_date" value="${expense.spent_date}"></label>
                <label>금액(원)<input type="number" name="amount" value="${expense.amount}"></label>
                <label>메모<input type="text" name="memo" maxlength="50" value="${expense.memo ?? ''}"></label>
                <label>카테고리<select name="category_no">${makeOptions(categories, expense.category_no, null)}</select></label>
                <label>결제수단<select name="payment_no">${makeOptions(payments, expense.payment_no, null)}</select></label>
                <button type="submit">수정</button>
            </form>
        `;
    },
    delete(expense) {
        return `
            <h2>지출 삭제</h2>
            <p class="notice">${expense.spent_date} ${expense.category} ${won(expense.amount)} 지출을 삭제하시겠습니까? 삭제하면 되돌릴 수 없습니다.</p>
            <form action="/delete" method="post">
                <input type="hidden" name="id" value="${expense.id}">
                <button type="submit" class="danger">삭제</button>
            </form>
        `;
    },
    read(expense) {
        return `
            <h2>${expense.spent_date} 지출</h2>
            <div class="detail">
                <p><span>카테고리</span><span class="badge">${expense.category}</span></p>
                <p><span>결제수단</span><span class="badge pay">${expense.payment}</span></p>
                <p><span>금액</span><strong>${won(expense.amount)}</strong></p>
                <p><span>메모</span>${expense.memo ?? ''}</p>
            </div>
        `;
    },
    // [생성형 AI 활용]
    search(categories, payments, expenses, q) {
        return `
            <h2>조건별 조회</h2>
            <form action="/search" method="get" class="filter">
                <label>카테고리<select name="category_no">${makeOptions(categories, q.category_no, '전체')}</select></label>
                <label>결제수단<select name="payment_no">${makeOptions(payments, q.payment_no, '전체')}</select></label>
                <label class="wide">기간
                    <div class="row"><input type="date" name="start" value="${q.start}"> ~ <input type="date" name="end" value="${q.end}"></div>
                </label>
                <label>메모에 들어간 글자<input type="text" name="memo" value="${q.memo}" placeholder="예: 버스"></label>
                <button type="submit">조회</button>
            </form>
            ${makeList(expenses)}
        `;
    },
    // [생성형 AI 활용]
    stats(payments, byCategory, byPayment, q) {
        // 카드 3개: 기간 안의 전체 합계, 횟수, 가장 많이 쓴 결제수단
        let totalAmount = 0;
        let totalCount = 0;
        for (let i = 0; i < byPayment.length; i++) {
            totalAmount += Number(byPayment[i].total);
            totalCount += Number(byPayment[i].cnt);
        }
        const topPayment = byPayment.length > 0 ? byPayment[0].name : '-';
        // 카테고리별 합계를 막대로 보여주기 위해 가장 큰 합계(맨 위 행)를 기준으로 비율 계산
        let categoryRows = '';
        for (let i = 0; i < byCategory.length; i++) {
            // [업그레이드] 지출이 없는 카테고리(합계 0, 평균 NULL)도 행으로 온다. 맨 위 합계가 0 이면 막대는 0.
            const max = Number(byCategory[0].total);
            const rate = max > 0 ? Number(byCategory[i].total) / max * 100 : 0;
            categoryRows += `<tr>
                <td><span class="badge">${byCategory[i].name}</span></td>
                <td class="num">${byCategory[i].cnt}회</td>
                <td class="num">${won(byCategory[i].total)}</td>
                <td class="num">${byCategory[i].average === null ? '-' : won(byCategory[i].average)}</td>
                <td class="bar-cell"><div class="bar" style="width: ${rate}%"></div></td>
            </tr>`;
        }
        if (byCategory.length === 0) {
            categoryRows = '<tr><td colspan="5" class="empty">조건에 맞는 지출이 없습니다.</td></tr>';
        }
        let paymentRows = '';
        for (let i = 0; i < byPayment.length; i++) {
            paymentRows += `<tr>
                <td><span class="badge pay">${byPayment[i].name}</span></td>
                <td class="num">${byPayment[i].cnt}회</td>
                <td class="num">${won(byPayment[i].total)}</td>
            </tr>`;
        }
        return `
            ${statsHead('')}
            <form action="/stats" method="get" class="filter">
                <label class="wide">기간
                    <div class="row"><input type="date" name="start" value="${q.start}"> ~ <input type="date" name="end" value="${q.end}"></div>
                </label>
                <label>결제수단<select name="payment_no">${makeOptions(payments, q.payment_no, '전체')}</select></label>
                <label>합계가 이 금액(원) 이상인 카테고리만<input type="number" name="min" value="${q.min}" placeholder="예: 10000"></label>
                <button type="submit">조회</button>
            </form>
            <div class="cards">
                <div class="card"><span>총 지출 (기간 기준)</span><strong>${won(totalAmount)}</strong></div>
                <div class="card"><span>지출 횟수</span><strong>${totalCount}회</strong></div>
                <div class="card"><span>가장 많이 쓴 결제수단</span><strong>${topPayment}</strong></div>
            </div>
            <h3>카테고리별</h3>
            <div class="table-wrap"><table>
                <tr><th>카테고리</th><th class="num">횟수</th><th class="num">합계</th><th class="num">평균</th><th></th></tr>
                ${categoryRows}
            </table></div>
            <h3>결제수단별 (기간만 적용)</h3>
            <div class="table-wrap"><table>
                <tr><th>결제수단</th><th class="num">횟수</th><th class="num">합계</th></tr>
                ${paymentRows}
            </table></div>
        `;
    },
    // [업그레이드] 소비 통계의 월별 탭: 달마다 합계 + 달 × 카테고리 표
    statsMonth(months, cells) {
        if (months.length === 0) {
            return statsHead('month') + '<p class="empty">지출이 없습니다.</p>';
        }
        const monthRows = barRows(months, (m) => m.month.slice(0, 7));
        // 월 × 카테고리: cells 는 (달, 카테고리) 한 칸이 한 행이다. 달마다 한 줄로 모은다.
        let header = '<th>달</th>';
        const categoryNames = [];
        for (let i = 0; i < cells.length && cells[i].month === cells[0].month; i++) {
            categoryNames.push(cells[i].category);
            header += `<th class="num">${cells[i].category}</th>`;
        }
        let gridRows = '';
        for (let i = 0; i < cells.length; i += categoryNames.length) {
            gridRows += `<tr><td>${cells[i].month.slice(0, 7)}</td>`;
            for (let j = 0; j < categoryNames.length; j++) {
                gridRows += `<td class="num">${won(cells[i + j].total)}</td>`;
            }
            gridRows += '</tr>';
        }
        return `
            ${statsHead('month')}
            <div class="table-wrap"><table>
                <tr><th>달</th><th class="num">횟수</th><th class="num">합계</th><th class="num">평균</th><th></th></tr>
                ${monthRows}
            </table></div>
            <h3>달 × 카테고리</h3>
            <div class="table-wrap"><table>
                <tr>${header}</tr>
                ${gridRows}
            </table></div>
        `;
    },
    // [업그레이드] 소비 통계의 주별 탭: 월요일 ~ 일요일
    statsWeek(weeks) {
        if (weeks.length === 0) {
            return statsHead('week') + '<p class="empty">지출이 없습니다.</p>';
        }
        return `
            ${statsHead('week')}
            <div class="table-wrap"><table>
                <tr><th>주 (월 ~ 일)</th><th class="num">횟수</th><th class="num">합계</th><th class="num">평균</th><th></th></tr>
                ${barRows(weeks, (w) => `${w.week_start} ~ ${w.week_end.slice(5)}`)}
            </table></div>
        `;
    },
    // [업그레이드] 소비 통계의 요일별 탭
    statsWeekday(days) {
        return `
            ${statsHead('weekday')}
            <div class="table-wrap"><table>
                <tr><th>요일</th><th class="num">횟수</th><th class="num">합계</th><th class="num">평균</th><th></th></tr>
                ${barRows(days, (d) => d.name)}
            </table></div>
        `;
    },
    // [업그레이드] 예산 설정. skipped 는 저장하지 못한 카테고리 이름들(4회 SAVEPOINT)
    budget(month, categories, status, skipped) {
        const ym = month.slice(0, 7);
        let inputRows = '';
        for (let i = 0; i < categories.length; i++) {
            const c = categories[i];
            inputRows += `<tr>
                <td><span class="badge">${c.name}</span></td>
                <td><input type="number" name="amount_${c.id}" value="${c.amount ?? ''}" placeholder="예산 없음"></td>
            </tr>`;
        }
        let statusRows = '';
        for (let i = 0; i < status.length; i++) {
            const b = status[i];
            const over = Number(b.is_over) === 1;
            statusRows += `<tr${over ? ' class="over"' : ''}>
                <td><span class="badge">${b.category}</span></td>
                <td class="num">${won(b.budget)}</td>
                <td class="num">${won(b.spent)}</td>
                <td class="num">${won(b.remaining)}</td>
                <td class="num">${Number(b.rate)}%</td>
                <td class="bar-cell"><div class="bar${over ? ' over' : ''}" style="width: ${Math.min(Number(b.rate), 100)}%"></div></td>
            </tr>`;
        }
        if (status.length === 0) {
            statusRows = '<tr><td colspan="6" class="empty">이 달에 정한 예산이 없습니다.</td></tr>';
        }
        const skippedNotice = skipped.length > 0
            ? `<p class="notice">저장하지 않은 줄: ${skipped.join(', ')}</p>` : '';
        return `
            <h2>예산</h2>
            ${skippedNotice}
            <form action="/budget" method="get" class="inline">
                <input type="month" name="month" value="${ym}">
                <button type="submit">보기</button>
            </form>
            <h3>${ym} 예산 대비 지출</h3>
            <div class="table-wrap"><table>
                <tr><th>카테고리</th><th class="num">예산</th><th class="num">지출</th><th class="num">남은 금액</th><th class="num">사용률</th><th></th></tr>
                ${statusRows}
            </table></div>
            <h3>${ym} 예산 정하기</h3>
            <form action="/budget/copy" method="post" class="inline">
                <input type="hidden" name="month" value="${ym}">
                <button type="submit">지난달 예산 복사</button>
            </form>
            <form action="/budget" method="post">
                <input type="hidden" name="month" value="${ym}">
                <div class="table-wrap"><table>
                    <tr><th>카테고리</th><th>예산(원)</th></tr>
                    ${inputRows}
                </table></div>
                <p><button type="submit">저장</button></p>
            </form>
        `;
    },
    // [업그레이드] 3회 자동 분석: 카드마다 결과 표와 쓰인 SQL
    insights(month, cards, results) {
        const ym = month.slice(0, 7);
        let html = `
            <h2>자동 분석</h2>
            <form action="/insights" method="get" class="inline">
                <input type="month" name="month" value="${ym}">
                <button type="submit">보기</button>
            </form>
            `;
        let k = 0;
        for (let i = 0; i < cards.length; i++) {
            html += `<section class="insight"><h3>${i + 1}. ${cards[i].title} <span class="badge">${cards[i].tag}</span></h3>`;
            for (let j = 0; j < cards[i].queries.length; j++) {
                const query = cards[i].queries[j];
                const rows = results[k];
                k++;
                if (query.label) {
                    html += `<h4>${query.label}</h4>`;
                }
                if (rows.length === 0) {
                    html += '<p class="empty">해당하는 것이 없습니다.</p>';
                } else {
                    html += '<div class="table-wrap"><table><tr>';
                    for (let c = 0; c < query.columns.length; c++) {
                        html += `<th${query.columns[c][2] === 'won' ? ' class="num"' : ''}>${query.columns[c][1]}</th>`;
                    }
                    html += '</tr>';
                    for (let r = 0; r < rows.length; r++) {
                        html += '<tr>';
                        for (let c = 0; c < query.columns.length; c++) {
                            const [key, , kind] = query.columns[c];
                            const value = rows[r][key];
                            if (kind === 'won') {
                                html += `<td class="num">${won(value)}</td>`;
                            } else {
                                html += `<td>${value ?? ''}</td>`;
                            }
                        }
                        html += '</tr>';
                    }
                    html += '</table></div>';
                }
                html += `<pre class="sql">${escapeHtml(query.sql)}</pre>`;
            }
            html += '</section>';
        }
        return html;
    },
    notice(message) {
        return `<p class="notice">${message}</p>`;
    },
    // [업그레이드] 2회: 카테고리·결제수단 관리
    //   지출이 있는 항목은 삭제 단추를 꺼 둔다. 요청이 직접 들어와도 외래키(RESTRICT)가 한 번 더 막는다.
    category(categories, payments) {
        function item(kind, row, usage) {
            const used = Number(row.cnt) > 0;
            return `<li>
                <form action="/category/rename" method="post" class="rename">
                    <input type="hidden" name="kind" value="${kind}">
                    <input type="hidden" name="id" value="${row.id}">
                    <input type="text" name="name" maxlength="20" value="${row.name}">
                    <button type="submit" class="ghost">저장</button>
                </form>
                <span class="usage">${usage}</span>
                <form action="/category/delete" method="post" onsubmit="return confirm('이 항목을 삭제할까요?')">
                    <input type="hidden" name="kind" value="${kind}">
                    <input type="hidden" name="id" value="${row.id}">
                    <button type="submit" class="danger ghost"${used ? ' disabled title="지출이 있어 삭제할 수 없습니다"' : ''}>삭제</button>
                </form>
            </li>`;
        }
        function addItem(kind, placeholder) {
            return `<li>
                <form action="/category/add" method="post" class="rename">
                    <input type="hidden" name="kind" value="${kind}">
                    <input type="text" name="name" maxlength="20" placeholder="${placeholder}">
                    <button type="submit">추가</button>
                </form>
            </li>`;
        }
        let categoryItems = '';
        for (let i = 0; i < categories.length; i++) {
            const c = categories[i];
            categoryItems += item('category', c, `지출 ${c.cnt}건 · 예산 ${c.budgets}개`);
        }
        let paymentItems = '';
        for (let i = 0; i < payments.length; i++) {
            const p = payments[i];
            paymentItems += item('payment', p, `지출 ${p.cnt}건`);
        }
        return `
            <h2>카테고리 관리</h2>
            <div class="manage">
                <section class="panel">
                    <h3>카테고리</h3>
                    <ul class="items">${categoryItems}${addItem('category', '새 카테고리')}</ul>
                </section>
                <section class="panel">
                    <h3>결제수단</h3>
                    <ul class="items">${paymentItems}${addItem('payment', '새 결제수단')}</ul>
                </section>
            </div>
            <section class="panel merge">
                <h3>카테고리 합치기</h3>
                <form action="/category/merge" method="post" class="inline" onsubmit="return confirm('합치면 되돌릴 수 없습니다. 합칠까요?')">
                    <select name="from">${makeOptions(categories, null, null)}</select>
                    <span class="arrow">→</span>
                    <select name="to">${makeOptions(categories, null, null)}</select>
                    <button type="submit">합치기</button>
                </form>
            </section>
        `;
    }
};
