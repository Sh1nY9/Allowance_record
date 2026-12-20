// 보고서 만들기: 화면 캡처 → report/보고서.md 를 HTML 로 → A4 PDF
//   node report/build.js shots <출력 폴더>   앱(http://127.0.0.1:3000, 표본 데이터)의 화면을 찍는다
//   node report/build.js pdf <출력 폴더>     <출력 폴더>/shots 의 그림을 넣어 보고서.html, 보고서.pdf 를 만든다
//   node report/build.js all <출력 폴더>
// 캡처 가운데 넷은 폼을 보내지만 DB 를 바꾸지 않는다(거부되거나, 같은 값을 다시 저장하거나, ROLLBACK 된다).
// 이름·학번: REPORT_STUDENT_ID, REPORT_NAME 환경 변수가 있으면 출력 HTML·PDF 의 [학번] [이름] 자리에 넣는다.
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const MarkdownIt = require('markdown-it');
const { launch } = require('./cdp');

const APP = process.env.APP_URL || 'http://127.0.0.1:3000';
const WIDTH = 1100;

// [파일 이름, 경로, { selector, maxHeight, until, action, width, css }]
const shots = [
    ['01-list', '/', { maxHeight: 900 }],
    ['03-stats-november', '/stats?start=2026-11-01&end=2026-11-30', { selector: '.body', until: ['.body h3', 1] }],
    ['04-monthly', '/monthly', { selector: '.body' }],
    ['05-budget', '/budget?month=2026-11', { selector: '.body', until: ['.body h3', 1] }],
    // 문구·학용품 칸만 -1000 으로 바꿔 저장: 그 줄은 SAVEPOINT 로 되돌아가고 나머지는 같은 값이 다시 저장된다
    ['06-budget-savepoint', '/budget?month=2026-11', {
        selector: '.body',
        until: ['.body h3', 1],
        action: `(() => {
            const input = document.querySelector('input[name=amount_3]');
            input.value = '-1000';
            input.form.submit();
        })()`
    }],
    // 10월 예산을 9월 것으로 바꾸려 한다: 10월 예산 다섯 줄을 DELETE 한 뒤 9월 예산을 INSERT 하는데
    // 9월 예산이 없어 0행 → 업무 규칙 위반으로 ROLLBACK, 지웠던 10월 예산이 되살아난다
    ['07-budget-copy-rollback', '/budget?month=2026-10', {
        selector: '.body',
        action: `document.querySelector('form[action="/budget/copy"]').submit()`
    }],
    ['07-budget-after-rollback', '/budget?month=2026-10', { selector: '.body table' }],
    ['08-insights-1', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(1)' }],
    ['08-insights-2', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(2)' }],
    ['08-insights-3', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(3)' }],
    ['08-insights-4', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(4)' }],
    ['08-insights-5', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(5)' }],
    ['08-insights-6', '/insights?month=2026-11', { selector: 'section.insight:nth-of-type(6)' }],
    ['09-category', '/category', { selector: '.body', until: ['.body h3', 2] }],
    // 지출이 있는 식비 삭제 → 외래키 RESTRICT 로 거부
    ['10-category-restrict', '/category', {
        selector: '.body',
        action: `(() => {
            for (const form of document.querySelectorAll('form[action="/category/delete"]')) {
                if (form.kind.value === 'category' && form.id.value === '1') { form.submit(); return; }
            }
            throw new Error('식비 삭제 폼 없음');
        })()`
    }],
    // 내일 날짜로 등록 → 트리거가 거부 (한국 시간 기준 내일)
    ['11-future-date', '/create', {
        selector: '.body',
        action: `(() => {
            const f = document.querySelector('form[action="/create"]');
            f.spent_date.value = new Date(Date.now() + 9 * 3600e3 + 86400e3).toISOString().slice(0, 10);
            f.amount.value = '3000';
            f.memo.value = '미래 날짜 시험';
            f.submit();
        })()`
    }],
    ['12-schema-1', '/schema', { selector: 'section.schema-part:nth-of-type(1)' }],
    // 제약 조건 표는 열이 일곱이라 앱에서는 옆으로 넘겨 본다. 그림에서 잘리지 않도록 이 한 장만 화면을 넓혀 찍는다
    ['12-schema-3', '/schema', {
        selector: 'section.schema-part:nth-of-type(3)', width: 1400, css: '.wrap { width: 1340px; }'
    }],
    ['12-schema-4', '/schema', { selector: 'section.schema-part:nth-of-type(4)' }],
    ['12-schema-7', '/schema', { selector: 'section.schema-part:nth-of-type(7)' }]
];

async function takeShots(out) {
    const dir = path.join(out, 'shots');
    fs.mkdirSync(dir, { recursive: true });
    const browser = await launch();
    try {
        for (const [name, url, opts = {}] of shots) {
            const page = await browser.newPage(opts.width || WIDTH, 1.5);
            await page.goto(APP + url);
            if (opts.action) {
                await page.submit(opts.action);
            }
            if (opts.css) {
                await page.evaluate(`(() => {
                    const style = document.createElement('style');
                    style.textContent = ${JSON.stringify(opts.css)};
                    document.head.appendChild(style);
                    return true;
                })()`);
            }
            // until: [선택자, 순번] 이면 그 요소 바로 위에서 자른다 (본문이 다루는 부분만 싣는다)
            let maxHeight = opts.maxHeight;
            if (opts.until) {
                maxHeight = await page.evaluate(`(() => {
                    const from = document.querySelector(${JSON.stringify(opts.selector)}).getBoundingClientRect().top;
                    const to = document.querySelectorAll(${JSON.stringify(opts.until[0])})[${opts.until[1]}].getBoundingClientRect().top;
                    return Math.round(to - from);
                })()`);
            }
            const file = path.join(dir, name + '.png');
            await page.screenshot(file, opts.selector, maxHeight);
            await page.close();
            console.log('찍음', path.relative(out, file));
        }
    } finally {
        await browser.close();
    }
}

// 보고서.md 에는 [학번] [이름] 자리표시만 둔다. 실제 값은 환경 변수로 받아 레포 밖 출력 폴더의 HTML·PDF 에만 넣는다.
function fillIdentity(text) {
    if (process.env.REPORT_STUDENT_ID) text = text.split('[학번]').join(process.env.REPORT_STUDENT_ID);
    if (process.env.REPORT_NAME) text = text.split('[이름]').join(process.env.REPORT_NAME);
    return text;
}

async function buildPdf(out) {
    const md = new MarkdownIt({ html: true });
    const text = fillIdentity(fs.readFileSync(path.join(__dirname, '보고서.md'), 'utf8'));
    const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
    const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>Allowance Record 보고서</title>
<style>${css}</style></head>
<body>${md.render(text)}</body></html>`;
    const htmlFile = path.join(out, '보고서.html');
    fs.writeFileSync(htmlFile, html);
    const browser = await launch();
    try {
        const page = await browser.newPage(800);
        await page.goto(url.pathToFileURL(path.resolve(htmlFile)).href);
        await page.pdf(path.join(out, '보고서.pdf'));
        await page.close();
    } finally {
        await browser.close();
    }
    console.log('만듦', path.join(out, '보고서.pdf'));
}

async function main() {
    const [mode, out] = process.argv.slice(2);
    if (!['shots', 'pdf', 'all'].includes(mode) || !out) {
        console.error('사용법: node report/build.js <shots|pdf|all> <출력 폴더>');
        process.exit(2);
    }
    fs.mkdirSync(out, { recursive: true });
    if (mode === 'shots' || mode === 'all') await takeShots(out);
    if (mode === 'pdf' || mode === 'all') await buildPdf(out);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
