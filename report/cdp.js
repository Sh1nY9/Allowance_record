// 헤드리스 Chrome 을 --remote-debugging-pipe 로 띄워 DevTools 프로토콜로 조종한다.
//   (파이프는 fd 3 으로 보내고 fd 4 로 받으며, 메시지는 NUL 문자로 끊는다. WebSocket 이 필요 없다.)
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = process.env.CHROME || path.join(os.homedir(), '.local/bin/google-chrome');

async function launch() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'allowance-chrome-'));
    const chrome = spawn(CHROME, [
        '--headless=new', '--mute-audio', '--disable-audio-output',
        '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
        '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`
    ], {
        stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
        // 리눅스의 Chrome 은 --lang 이 아니라 환경 변수로 화면 언어를 정한다(날짜 칸이 「2026년 11월」로 나온다)
        env: { ...process.env, LANGUAGE: 'ko', LANG: 'ko_KR.UTF-8' }
    });
    const toChrome = chrome.stdio[3];
    const fromChrome = chrome.stdio[4];

    let nextId = 1;
    const pending = new Map();
    const listeners = [];
    let buffer = Buffer.alloc(0);
    fromChrome.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        let end;
        while ((end = buffer.indexOf(0)) >= 0) {
            const message = JSON.parse(buffer.subarray(0, end).toString('utf8'));
            buffer = buffer.subarray(end + 1);
            if (message.id && pending.has(message.id)) {
                const { resolve, reject } = pending.get(message.id);
                pending.delete(message.id);
                if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
                else resolve(message.result);
            } else if (message.method) {
                for (const listener of [...listeners]) listener(message);
            }
        }
    });

    function send(method, params = {}, sessionId) {
        const id = nextId++;
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
            toChrome.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
        });
    }

    function waitFor(method, sessionId, timeoutMs = 15000) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), timeoutMs);
            const listener = (message) => {
                if (message.method === method && message.sessionId === sessionId) {
                    clearTimeout(timer);
                    listeners.splice(listeners.indexOf(listener), 1);
                    resolve(message.params);
                }
            };
            listeners.push(listener);
        });
    }

    // 새 탭 하나를 열어 그 탭에 붙는다
    async function newPage(width, scale = 1) {
        const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
        await send('Page.enable', {}, sessionId);
        await send('Runtime.enable', {}, sessionId);
        await send('Emulation.setDeviceMetricsOverride',
            { width, height: 900, deviceScaleFactor: scale, mobile: false }, sessionId);
        async function evaluate(expression) {
            const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
            if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + expression);
            return r.result.value;
        }
        async function settle() {
            await evaluate('document.fonts.ready.then(() => true)');
        }
        return {
            async goto(url) {
                const loaded = waitFor('Page.loadEventFired', sessionId);
                await send('Page.navigate', { url }, sessionId);
                await loaded;
                await settle();
            },
            // 페이지 안에서 JS 를 돌려 폼을 보내는 등 다음 페이지로 넘어갈 때
            async submit(expression) {
                const loaded = waitFor('Page.loadEventFired', sessionId);
                await evaluate(expression);
                await loaded;
                await settle();
            },
            evaluate,
            // 페이지 전체(높이 끝까지) 또는 selector 요소 하나를 PNG 로. maxHeight 가 있으면 위에서 그만큼만
            async screenshot(file, selector, maxHeight) {
                let clip;
                if (selector) {
                    clip = await evaluate(`(() => {
                        const el = document.querySelector(${JSON.stringify(selector)});
                        if (!el) return null;
                        const r = el.getBoundingClientRect();
                        return { x: Math.max(r.left + scrollX - 8, 0), y: Math.max(r.top + scrollY - 8, 0),
                                 width: r.width + 16, height: r.height + 16 };
                    })()`);
                    if (!clip) throw new Error('요소 없음: ' + selector);
                } else {
                    const size = await evaluate('({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight })');
                    clip = { x: 0, y: 0, width: size.w, height: size.h };
                }
                if (maxHeight) {
                    clip.height = Math.min(clip.height, maxHeight);
                }
                const r = await send('Page.captureScreenshot',
                    { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } }, sessionId);
                fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
            },
            async pdf(file) {
                // 머리글은 비우고 바닥글에는 쪽 번호만 (기본 머리글·바닥글은 파일 경로와 날짜를 찍는다)
                const r = await send('Page.printToPDF', {
                    printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
                    headerTemplate: '<span></span>',
                    footerTemplate: '<div style="width:100%;text-align:center;font-size:8px;color:#888;"><span class="pageNumber"></span></div>'
                }, sessionId);
                fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
            },
            close: () => send('Target.closeTarget', { targetId })
        };
    }

    const exited = new Promise((resolve) => chrome.once('exit', resolve));
    async function close() {
        send('Browser.close').catch(() => {});
        // Chrome 이 다 끝난 뒤에 임시 프로필을 지운다(끝나기 전에는 아직 쓰고 있다)
        const timer = setTimeout(() => chrome.kill(), 10000);
        await exited;
        clearTimeout(timer);
        fs.rmSync(profile, { recursive: true, force: true });
    }

    return { newPage, close };
}

module.exports = { launch };
