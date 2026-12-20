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
                        --primary: #059669;
                        --primary-dark: #047857;
                        --primary-soft: #d1fae5;
                        --danger: #dc2626;
                        --bg: #f1f5f4;
                        --text: #1f2937;
                        --muted: #6b7280;
                        --line: #e5e7eb;
                    }
                    * {
                        box-sizing: border-box;
                    }
                    body {
                        margin: 0;
                        font-family: -apple-system, "Segoe UI", "Malgun Gothic", Arial, sans-serif;
                        background: var(--bg);
                        color: var(--text);
                        line-height: 1.5;
                    }
                    .wrap {
                        width: 960px;
                        max-width: 100%;
                        margin: 32px auto;
                        padding: 0 16px;
                    }
                    .header {
                        background: linear-gradient(135deg, var(--primary), var(--primary-dark));
                        color: white;
                        padding: 24px 32px;
                        border-radius: 16px;
                        box-shadow: 0 4px 14px rgba(5, 150, 105, 0.25);
                        margin-bottom: 20px;
                    }
                    .header h1 {
                        margin: 0;
                        font-size: 26px;
                    }
                    .header p {
                        margin: 4px 0 0;
                        font-size: 14px;
                        opacity: 0.85;
                    }
                    .header a {
                        color: white;
                        text-decoration: none;
                    }
                    .content {
                        display: grid;
                        grid-template-columns: 200px 1fr;
                        gap: 20px;
                        align-items: start;
                    }
                    .menu, .body {
                        background: white;
                        border-radius: 16px;
                        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06);
                    }
                    .menu {
                        padding: 12px;
                    }
                    .menu a {
                        display: block;
                        padding: 10px 14px;
                        margin-bottom: 4px;
                        border-radius: 10px;
                        color: var(--text);
                        font-weight: 600;
                    }
                    .menu a:hover {
                        background: var(--primary-soft);
                        color: var(--primary-dark);
                        text-decoration: none;
                    }
                    .menu hr {
                        border: none;
                        border-top: 1px solid var(--line);
                        margin: 10px 4px;
                    }
                    .body {
                        padding: 28px;
                        min-width: 0;
                    }
                    .body h2 {
                        margin: 0 0 18px;
                        font-size: 22px;
                    }
                    .body h3 {
                        margin: 28px 0 10px;
                        font-size: 17px;
                    }
                    a {
                        color: var(--primary-dark);
                        text-decoration: none;
                    }
                    a:hover {
                        text-decoration: underline;
                    }
                    .table-wrap {
                        overflow-x: auto;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                    }
                    th {
                        text-align: left;
                        font-size: 13px;
                        color: var(--muted);
                        background: #f9fafb;
                    }
                    th, td {
                        padding: 10px 12px;
                        border-bottom: 1px solid var(--line);
                        white-space: nowrap;
                    }
                    td:last-child {
                        white-space: normal;
                    }
                    tr:hover td {
                        background: #f9fafb;
                    }
                    .num {
                        text-align: right;
                        font-variant-numeric: tabular-nums;
                    }
                    td.num {
                        font-weight: 700;
                    }
                    .badge {
                        display: inline-block;
                        padding: 2px 10px;
                        border-radius: 999px;
                        background: var(--primary-soft);
                        color: var(--primary-dark);
                        font-size: 13px;
                        font-weight: 600;
                    }
                    .badge.pay {
                        background: #e0e7ff;
                        color: #3730a3;
                    }
                    .empty {
                        color: var(--muted);
                        padding: 24px 0;
                    }
                    form label {
                        display: block;
                        margin-bottom: 14px;
                        font-size: 14px;
                        font-weight: 600;
                        color: var(--muted);
                    }
                    form input[type=text], form input[type=number], form input[type=date], form select {
                        display: block;
                        width: 100%;
                        max-width: 420px;
                        margin-top: 6px;
                        padding: 10px 12px;
                        border: 1px solid #d1d5db;
                        border-radius: 10px;
                        font-size: 15px;
                        font-family: inherit;
                        color: var(--text);
                        background: white;
                    }
                    form input:focus, form select:focus {
                        outline: none;
                        border-color: var(--primary);
                        box-shadow: 0 0 0 3px var(--primary-soft);
                    }
                    .row {
                        display: flex;
                        gap: 8px;
                        align-items: center;
                        flex-wrap: wrap;
                    }
                    .row input {
                        flex: 1 1 150px;
                        width: auto !important;
                        min-width: 0;
                        max-width: 200px !important;
                    }
                    button {
                        padding: 10px 22px;
                        border: none;
                        border-radius: 10px;
                        background: var(--primary);
                        color: white;
                        font-size: 15px;
                        font-weight: 700;
                        cursor: pointer;
                    }
                    button:hover {
                        background: var(--primary-dark);
                    }
                    button.danger {
                        background: var(--danger);
                    }
                    button.danger:hover {
                        background: #b91c1c;
                    }
                    .filter {
                        background: #f9fafb;
                        border: 1px solid var(--line);
                        border-radius: 12px;
                        padding: 18px 20px 20px;
                        margin-bottom: 22px;
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        column-gap: 20px;
                    }
                    .filter label {
                        margin-bottom: 8px;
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
                    .cards {
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 12px;
                        margin-bottom: 8px;
                    }
                    .card {
                        background: var(--primary-soft);
                        border-radius: 12px;
                        padding: 14px 16px;
                    }
                    .card span {
                        display: block;
                        font-size: 13px;
                        color: var(--primary-dark);
                    }
                    .card strong {
                        font-size: 22px;
                        color: var(--primary-dark);
                    }
                    .bar {
                        height: 10px;
                        min-width: 4px;
                        border-radius: 999px;
                        background: var(--primary);
                    }
                    .bar-cell {
                        width: 35%;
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
                        padding: 14px 16px;
                        border-radius: 10px;
                        background: #fef2f2;
                        color: #991b1b;
                        margin-bottom: 18px;
                    }
                    .inline {
                        display: flex;
                        gap: 6px;
                        align-items: center;
                        margin: 0;
                    }
                    .inline input[type=text], .inline input[type=number], .inline select {
                        margin-top: 0;
                        padding: 6px 10px;
                        max-width: 180px;
                    }
                    .inline button {
                        padding: 6px 14px;
                        font-size: 14px;
                    }
                    tr.over td {
                        background: #fef2f2;
                    }
                    tr.over td.num {
                        color: var(--danger);
                    }
                    .bar.over {
                        background: var(--danger);
                    }
                    .insight {
                        border: 1px solid var(--line);
                        border-radius: 12px;
                        padding: 16px 18px;
                        margin-bottom: 16px;
                    }
                    .insight h3 {
                        margin: 0 0 10px;
                    }
                    .insight h4 {
                        margin: 14px 0 6px;
                        font-size: 15px;
                    }
                    pre.sql {
                        background: #0f172a;
                        color: #e2e8f0;
                        border-radius: 10px;
                        padding: 12px 14px;
                        font-size: 13px;
                        overflow-x: auto;
                        white-space: pre;
                    }
                    pre.sql.wrap {
                        white-space: pre-wrap;
                        word-break: break-all;
                    }
                    .muted {
                        color: var(--muted);
                    }
                    @media (max-width: 760px) {
                        .wrap {
                            margin: 16px auto;
                        }
                        .header {
                            padding: 18px 20px;
                        }
                        .content {
                            grid-template-columns: 1fr;
                        }
                        .menu {
                            display: flex;
                            flex-wrap: wrap;
                            gap: 4px;
                        }
                        .menu hr {
                            display: none;
                        }
                        .body {
                            padding: 18px;
                        }
                        .cards {
                            grid-template-columns: 1fr;
                        }
                        .filter {
                            grid-template-columns: 1fr;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="wrap">
                    <div class="header">
                        <h1><a href="/">소비 통계 가계부</a></h1>
                        <p>용돈 지출을 카테고리·결제수단과 함께 기록하고 통계로 확인해요</p>
                    </div>
                    <div class="content">
                        <div class="menu">
                            ${menu}
                        </div>
                        <div class="body">
                            ${body}
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
    },
    menu(id) {
        let result = '<a href="/">지출 목록</a>';
        result += '<a href="/create">지출 등록</a>';
        result += '<a href="/search">조건별 조회</a>';
        result += '<a href="/stats">소비 통계</a>';
        result += '<a href="/monthly">월별 통계</a>';
        result += '<a href="/budget">예산</a>';
        result += '<a href="/insights">자동 분석</a>';
        result += '<a href="/category">카테고리 관리</a>';
        result += '<a href="/schema">DB 구조</a>';
        if (id) {
            result += '<hr>';
            result += `<a href="/update/${id}">이 지출 수정</a>`;
            result += `<a href="/delete/${id}">이 지출 삭제</a>`;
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
            <h2>소비 통계</h2>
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
    // [업그레이드] 월별 통계
    monthly(months, cells) {
        if (months.length === 0) {
            return '<h2>월별 통계</h2><p class="empty">지출이 없습니다.</p>';
        }
        let max = 0;
        for (let i = 0; i < months.length; i++) {
            max = Math.max(max, Number(months[i].total));
        }
        let monthRows = '';
        for (let i = 0; i < months.length; i++) {
            const rate = max > 0 ? Number(months[i].total) / max * 100 : 0;
            monthRows += `<tr>
                <td>${months[i].month.slice(0, 7)}</td>
                <td class="num">${months[i].cnt}회</td>
                <td class="num">${won(months[i].total)}</td>
                <td class="num">${won(months[i].average)}</td>
                <td class="bar-cell"><div class="bar" style="width: ${rate}%"></div></td>
            </tr>`;
        }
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
            <h2>월별 통계</h2>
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
    // [업그레이드] 5회 데이터 사전 + 6회 권한
    schema(results, createSql) {
        const [tables, columns, constraints, indexes, views, grants] = results;
        function table(headers, rows, keys) {
            let html = '<div class="table-wrap"><table><tr>';
            for (let i = 0; i < headers.length; i++) {
                html += `<th>${headers[i]}</th>`;
            }
            html += '</tr>';
            for (let r = 0; r < rows.length; r++) {
                html += '<tr>';
                for (let k = 0; k < keys.length; k++) {
                    html += `<td>${escapeHtml(rows[r][keys[k]] ?? '')}</td>`;
                }
                html += '</tr>';
            }
            return html + '</table></div>';
        }
        let creates = '';
        for (let i = 0; i < createSql.length; i++) {
            creates += `<pre class="sql">${escapeHtml(createSql[i])}</pre>`;
        }
        let viewDefs = '';
        for (let i = 0; i < views.length; i++) {
            viewDefs += `<h4>${views[i].TABLE_NAME}</h4><pre class="sql wrap">${escapeHtml(views[i].VIEW_DEFINITION)}</pre>`;
        }
        let grantText = '';
        for (let i = 0; i < grants.length; i++) {
            grantText += Object.values(grants[i])[0] + ';\n';
        }
        return `
            <h2>DB 구조</h2>
            <section class="schema-part">
            <h3>표와 뷰 (TABLES)</h3>
            ${table(['이름', '종류'], tables, ['TABLE_NAME', 'TABLE_TYPE'])}
            </section>
            <section class="schema-part">
            <h3>열 (COLUMNS)</h3>
            ${table(['표', '열', '자료형', 'NULL', '기본값'], columns, ['TABLE_NAME', 'COLUMN_NAME', 'COLUMN_TYPE', 'IS_NULLABLE', 'COLUMN_DEFAULT'])}
            </section>
            <section class="schema-part">
            <h3>제약 조건 (TABLE_CONSTRAINTS · KEY_COLUMN_USAGE · REFERENTIAL_CONSTRAINTS · CHECK_CONSTRAINTS)</h3>
            ${table(['표', '이름', '종류', '열', '가리키는 표', '삭제 규칙', 'CHECK'], constraints,
                ['TABLE_NAME', 'CONSTRAINT_NAME', 'CONSTRAINT_TYPE', 'columns', 'ref_table', 'DELETE_RULE', 'CHECK_CLAUSE'])}
            </section>
            <section class="schema-part">
            <h3>인덱스 (STATISTICS)</h3>
            ${table(['표', '인덱스', '순서', '열', '중복 허용'], indexes, ['TABLE_NAME', 'INDEX_NAME', 'SEQ_IN_INDEX', 'COLUMN_NAME', 'NON_UNIQUE'])}
            </section>
            <section class="schema-part">
            <h3>뷰 정의 (VIEWS)</h3>
            ${viewDefs}
            </section>
            <section class="schema-part">
            <h3>SHOW CREATE TABLE</h3>
            ${creates}
            </section>
            <section class="schema-part">
            <h3>이 화면을 읽는 계정의 권한 (SHOW GRANTS 가운데 전역과 이 DB)</h3>
            <pre class="sql">${escapeHtml(grantText)}</pre>
            </section>
        `;
    },
    notice(message) {
        return `<p class="notice">${message}</p>`;
    },
    // [업그레이드] 2회: 카테고리·결제수단 관리
    category(categories, payments) {
        function renameForm(kind, row) {
            return `<form action="/category/rename" method="post" class="inline">
                <input type="hidden" name="kind" value="${kind}">
                <input type="hidden" name="id" value="${row.id}">
                <input type="text" name="name" maxlength="20" value="${row.name}">
                <button type="submit">이름 변경</button>
            </form>`;
        }
        function deleteForm(kind, row) {
            return `<form action="/category/delete" method="post" class="inline">
                <input type="hidden" name="kind" value="${kind}">
                <input type="hidden" name="id" value="${row.id}">
                <button type="submit" class="danger">삭제</button>
            </form>`;
        }
        function addForm(kind) {
            return `<form action="/category/add" method="post" class="inline">
                <input type="hidden" name="kind" value="${kind}">
                <input type="text" name="name" maxlength="20" placeholder="새 이름">
                <button type="submit">추가</button>
            </form>`;
        }
        let categoryRows = '';
        for (let i = 0; i < categories.length; i++) {
            const c = categories[i];
            categoryRows += `<tr>
                <td>${renameForm('category', c)}</td>
                <td class="num">${c.cnt}건</td>
                <td class="num">${c.budgets}개</td>
                <td>${deleteForm('category', c)}</td>
            </tr>`;
        }
        let paymentRows = '';
        for (let i = 0; i < payments.length; i++) {
            const p = payments[i];
            paymentRows += `<tr>
                <td>${renameForm('payment', p)}</td>
                <td class="num">${p.cnt}건</td>
                <td>${deleteForm('payment', p)}</td>
            </tr>`;
        }
        return `
            <h2>카테고리 관리</h2>
            <p class="muted">지출이 있는 항목은 삭제할 수 없습니다(외래키 RESTRICT). 지출이 없는 카테고리를 삭제하면 그 예산도 함께 지워집니다(외래키 CASCADE).</p>
            <h3>카테고리</h3>
            <div class="table-wrap"><table>
                <tr><th>이름</th><th class="num">지출</th><th class="num">예산</th><th></th></tr>
                ${categoryRows}
            </table></div>
            ${addForm('category')}
            <h3>카테고리 합치기</h3>
            <form action="/category/merge" method="post" class="inline">
                <select name="from">${makeOptions(categories, null, null)}</select>
                <span>을(를)</span>
                <select name="to">${makeOptions(categories, null, null)}</select>
                <span>(으)로</span>
                <button type="submit">합치기</button>
            </form>
            <h3>결제수단</h3>
            <div class="table-wrap"><table>
                <tr><th>이름</th><th class="num">지출</th><th></th></tr>
                ${paymentRows}
            </table></div>
            ${addForm('payment')}
        `;
    }
};
