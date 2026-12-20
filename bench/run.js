// 인덱스 실험: 100만 건에서 인덱스를 하나씩 더하며 같은 질의 다섯 개를 잰다.
//   먼저 scripts/db.sh bench 로 allowance_bench 를 만든다. 결과는 화면과 bench/results.md 에 쓴다.
//   단계는 누적이다: S0 기본키만 → S1 +(spent_date) → S2 +(category_no, spent_date) → S3 +(memo)
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const ROOT = path.join(__dirname, '..');
const DB = 'allowance_bench';
const RUNS = 7;
const INSERT_RUNS = 5;

const queries = [
    ['Q1', '한 달 기간 조회, 최근순 50건 (지출 목록)',
        "SELECT id, spent_date, category_no, amount, memo FROM expense WHERE spent_date >= '2026-10-01' AND spent_date < '2026-11-01' ORDER BY spent_date DESC, id DESC LIMIT 50"],
    ['Q2', '월별 집계 (월별 통계)',
        "SELECT DATE_FORMAT(spent_date, '%Y-%m') AS m, COUNT(*), SUM(amount) FROM expense GROUP BY m"],
    ['Q3', '카테고리 + 기간 집계 (소비 통계)',
        "SELECT COUNT(*), SUM(amount) FROM expense WHERE category_no = 2 AND spent_date >= '2026-01-01' AND spent_date < '2026-07-01'"],
    ['Q4', "메모에 '버스'가 들어간 지출",
        "SELECT COUNT(*) FROM expense WHERE memo LIKE '%버스%'"],
    ['Q5', "메모가 '버스'로 시작하는 지출",
        "SELECT COUNT(*) FROM expense WHERE memo LIKE '버스%'"]
];

const stages = [
    ['S0', '기본키만', null, null],
    ['S1', '+ (spent_date)', 'idx_date', 'CREATE INDEX idx_date ON expense (spent_date)'],
    ['S2', '+ (category_no, spent_date)', 'idx_cat_date', 'CREATE INDEX idx_cat_date ON expense (category_no, spent_date)'],
    ['S3', '+ (memo)', 'idx_memo', 'CREATE INDEX idx_memo ON expense (memo)']
];

function readEnv(file) {
    const env = {};
    for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')) {
        const m = line.match(/^([A-Z_]+)=(.*)$/);
        if (m) env[m[1]] = m[2];
    }
    return env;
}

function median(values) {
    const s = [...values].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
}

async function timed(conn, sql) {
    const start = process.hrtime.bigint();
    await conn.query(sql);
    return Number(process.hrtime.bigint() - start) / 1e6;
}

const fmt = (ms) => ms.toFixed(1);

async function main() {
    const conn = await mysql.createConnection({
        host: '127.0.0.1', port: 3307, user: 'root', database: DB,
        password: readEnv('.secrets/root.env').MYSQL_ROOT_PASSWORD,
        serverPublicKey: fs.readFileSync(path.join(ROOT, '.secrets/mysql_public_key.pem'), 'utf8')
    });
    const [[info]] = await conn.query('select version() as v, count(*) as n, @@innodb_buffer_pool_size / 1024 / 1024 as bp from expense');

    // 다시 돌려도 S0 부터 시작하도록 실험용 인덱스를 지운다
    const [existing] = await conn.query(
        "select distinct index_name as n from information_schema.statistics where table_schema = ? and table_name = 'expense' and index_name <> 'PRIMARY'", [DB]);
    for (const row of existing) {
        await conn.query(`DROP INDEX ${row.n} ON expense`);
    }

    const result = {};      // result[stage][query] = { ms, explain, analyze }
    const cost = {};        // cost[stage] = { build, sizeMb, insertMs }
    for (const [stage, , index, ddl] of stages) {
        let build = null;
        if (ddl) {
            build = await timed(conn, ddl);
        }
        await conn.query('ANALYZE TABLE expense');
        result[stage] = {};
        for (const [q, , sql] of queries) {
            await conn.query(sql);  // 예열
            const times = [];
            for (let i = 0; i < RUNS; i++) {
                times.push(await timed(conn, sql));
            }
            const [[plan]] = await conn.query('EXPLAIN ' + sql);
            const [[analyze]] = await conn.query('EXPLAIN ANALYZE ' + sql);
            result[stage][q] = {
                ms: median(times),
                explain: `${plan.type} / ${plan.key ?? '-'} / ${plan.rows}`,
                analyze: Object.values(analyze)[0]
            };
            console.error(`${stage} ${q} ${fmt(median(times))} ms  ${result[stage][q].explain}`);
        }
        // 인덱스의 비용: 기본키를 뺀 인덱스 크기와 1만 건 INSERT 시간. 넣은 1만 건은 재고 나서 지운다.
        const [sizes] = await conn.query(
            `select coalesce(sum(stat_value), 0) * @@innodb_page_size as bytes from mysql.innodb_index_stats
             where database_name = ? and table_name = 'expense' and stat_name = 'size' and index_name <> 'PRIMARY'`, [DB]);
        const inserts = [];
        for (let i = 0; i < INSERT_RUNS; i++) {
            inserts.push(await timed(conn,
                'INSERT INTO expense (category_no, payment_no, amount, memo, spent_date) SELECT category_no, payment_no, amount, memo, spent_date FROM expense WHERE id <= 10000'));
            await conn.query('DELETE FROM expense WHERE id > 1000000');
        }
        cost[stage] = { build, sizeMb: Number(sizes[0].bytes) / 1024 / 1024, insertMs: median(inserts) };
        console.error(`${stage} index ${index ?? '-'} build ${build === null ? '-' : fmt(build)} ms, insert 10k ${fmt(median(inserts))} ms`);
    }
    await conn.end();

    const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
    let md = '# 인덱스 실험 결과\n\n';
    md += `- 실행: ${now} (KST), MySQL ${info.v}, 버퍼 풀 ${Number(info.bp)}MB, expense ${Number(info.n).toLocaleString('ko-KR')}행 (scripts/db.sh bench 로 만든 고정 데이터)\n`;
    md += `- 단계는 누적이다. 시간은 예열 1회 뒤 ${RUNS}회 실행의 중앙값(ms), 같은 컴퓨터의 Node.js 에서 질의를 보내고 결과를 다 받을 때까지.\n\n`;
    md += '## 질의\n\n';
    for (const [q, label, sql] of queries) {
        md += `- **${q}** ${label}  \n  \`${sql}\`\n`;
    }
    md += '\n## 실행 시간 (ms)\n\n| 질의 |';
    for (const [stage, label] of stages) md += ` ${stage} ${label} |`;
    md += '\n|---|' + stages.map(() => '---:|').join('') + '\n';
    for (const [q] of queries) {
        md += `| ${q} |` + stages.map(([s]) => ` ${fmt(result[s][q].ms)} |`).join('') + '\n';
    }
    md += '\n## 실행 계획 (EXPLAIN 의 type / key / rows)\n\n| 질의 |' + stages.map(([s]) => ` ${s} |`).join('');
    md += '\n|---|' + stages.map(() => '---|').join('') + '\n';
    for (const [q] of queries) {
        md += `| ${q} |` + stages.map(([s]) => ` ${result[s][q].explain} |`).join('') + '\n';
    }
    md += `\n## 인덱스의 비용\n\n| 단계 | 인덱스 만들기 (ms) | 기본키 밖 인덱스 크기 (MB) | 1만 건 INSERT (ms, ${INSERT_RUNS}회 중앙값) |\n|---|---:|---:|---:|\n`;
    for (const [stage, label] of stages) {
        const c = cost[stage];
        md += `| ${stage} ${label} | ${c.build === null ? '-' : fmt(c.build)} | ${c.sizeMb.toFixed(1)} | ${fmt(c.insertMs)} |\n`;
    }
    md += '\n## EXPLAIN ANALYZE (실제 실행 계획, 첫 줄)\n\n';
    for (const [stage, label] of stages) {
        md += `### ${stage} ${label}\n\n`;
        for (const [q] of queries) {
            md += `**${q}**\n\n\`\`\`\n${result[stage][q].analyze.split('\n')[0].trim()}\n\`\`\`\n\n`;
        }
    }
    fs.writeFileSync(path.join(__dirname, 'results.md'), md);
    console.log(md);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
