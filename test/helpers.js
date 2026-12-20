// 시험 도우미. 이 파일은 함수만 내보낸다(node --test 는 test/*.test.js 만 돌린다).
const { spawnSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

const ROOT = path.join(__dirname, '..');

function readEnv(file) {
    const env = {};
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const line of text.split('\n')) {
        const m = line.match(/^([A-Z_]+)=(.*)$/);
        if (m) env[m[1]] = m[2];
    }
    return env;
}

// DB 를 지우고 새로 만든다. stage: 'v1' | 'all'
function setupDb(name, stage, opts = {}) {
    const args = [path.join(ROOT, 'scripts/db.sh'), 'setup', name, stage];
    if (opts.sample) args.push('--sample');
    const r = spawnSync('bash', args, { encoding: 'utf8' });
    if (r.status !== 0) {
        throw new Error(`db.sh setup ${name} ${stage} 실패:\n${r.stderr}\n${r.stdout}`);
    }
    return r.stdout;
}

function rootCreds() {
    return { user: 'root', password: readEnv('.secrets/root.env').MYSQL_ROOT_PASSWORD };
}

function hasAppAccounts() {
    return fs.existsSync(path.join(ROOT, '.secrets/app.env'));
}

function appEnv() {
    if (!hasAppAccounts()) {
        const r = rootCreds();
        return { DB_USER: r.user, DB_PASSWORD: r.password, READER_USER: r.user, READER_PASSWORD: r.password };
    }
    const e = readEnv('.secrets/app.env');
    return { DB_USER: e.DB_USER, DB_PASSWORD: e.DB_PASSWORD, READER_USER: e.READER_USER, READER_PASSWORD: e.READER_PASSWORD };
}

const PUBLIC_KEY_FILE = path.join(ROOT, '.secrets/mysql_public_key.pem');

function connect(db, creds) {
    return mysql.createConnection({
        host: '127.0.0.1', port: 3307, database: db, dateStrings: true,
        serverPublicKey: fs.readFileSync(PUBLIC_KEY_FILE, 'utf8'), ...creds
    });
}

function rootConn(db) {
    return connect(db, rootCreds());
}

function appConn(db) {
    const e = appEnv();
    return connect(db, { user: e.DB_USER, password: e.DB_PASSWORD });
}

function readerConn(db) {
    const e = appEnv();
    return connect(db, { user: e.READER_USER, password: e.READER_PASSWORD });
}

// 앱을 자식 프로세스로 띄우고 GET / 가 응답할 때까지 기다린다.
// opts.as === 'root' 이면 root 로 띄운다(v1 DB 에는 앱 계정 권한이 없다).
async function startApp(db, port, opts = {}) {
    let creds = appEnv();
    if (opts.as === 'root') {
        const r = rootCreds();
        creds = { DB_USER: r.user, DB_PASSWORD: r.password, READER_USER: r.user, READER_PASSWORD: r.password };
    }
    const env = { ...process.env, ...creds, DB_NAME: db, PORT: String(port), DB_PUBLIC_KEY_FILE: PUBLIC_KEY_FILE, ...opts.env };
    const child = spawn(process.execPath, ['main.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    child.stdout.on('data', (d) => { log += d; });
    child.stderr.on('data', (d) => { log += d; });
    let exited = false;
    child.on('exit', () => { exited = true; });
    const url = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) {
        if (exited) throw new Error(`앱이 바로 끝났다:\n${log}`);
        try {
            const r = await fetch(url + '/');
            if (r.status === 200) {
                return {
                    url,
                    log: () => log,
                    stop: () => new Promise((resolve) => {
                        if (exited) return resolve();
                        child.once('exit', resolve);
                        child.kill();
                    })
                };
            }
        } catch (e) {
            // 아직 안 떴다
        }
        await new Promise((r) => setTimeout(r, 100));
    }
    child.kill();
    throw new Error(`앱이 10초 안에 뜨지 않았다:\n${log}`);
}

async function get(url) {
    const r = await fetch(url, { redirect: 'manual' });
    return { status: r.status, body: await r.text(), location: r.headers.get('location') };
}

// fields 는 객체 또는 [이름, 값] 배열의 배열
async function post(url, fields) {
    const r = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString()
    });
    return { status: r.status, body: await r.text(), location: r.headers.get('location') };
}

// HTML 표의 행들을 [칸 글자, ...] 배열로. 태그를 걷고 앞뒤 공백을 지운다.
function rows(html) {
    const result = [];
    const trs = html.split(/<tr\b[^>]*>/).slice(1);
    for (const tr of trs) {
        const body = tr.split('</tr>')[0];
        const cells = body.split(/<\/t[dh]>/).slice(0, -1)
            .map((c) => c.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim());
        result.push(cells);
    }
    return result;
}

// cells 로 시작하는 행이 있는가
function hasRow(html, cells) {
    return rows(html).some((r) => cells.every((c, i) => r[i] === c));
}

// 통계 카드 <span>이름</span><strong>값</strong> 의 값
function card(html, label) {
    const m = html.match(new RegExp(`<span>${label.replace(/[()]/g, '\\$&')}</span><strong>(.*?)</strong>`));
    return m ? m[1] : null;
}

module.exports = {
    ROOT, readEnv, setupDb, rootConn, appConn, readerConn, hasAppAccounts,
    startApp, get, post, rows, hasRow, card
};
