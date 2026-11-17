// 헤드리스 Chrome을 DevTools 프로토콜로 직접 조작하는 최소 도우미 (외부 라이브러리 없음)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const CHROME_CANDIDATES = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
].filter(Boolean);

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function openApp() {
    const exe = CHROME_CANDIDATES.find(p => fs.existsSync(p));
    if (!exe) throw new Error('Chrome을 찾을 수 없습니다. CHROME_PATH 환경 변수로 실행 파일 경로를 지정해주세요.');

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-backup-test-'));
    const profile = path.join(tmp, 'profile');
    const proc = spawn(exe, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        '--no-first-run', '--no-default-browser-check', '--window-size=1280,900', 'about:blank',
    ], { stdio: 'ignore' });

    // 포트 0 → Chrome이 고른 포트를 DevToolsActivePort 파일에 기록
    const portFile = path.join(profile, 'DevToolsActivePort');
    let port = null;
    for (let i = 0; i < 150 && !port; i++) {
        if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim() || null;
        if (!port) await sleep(100);
    }
    if (!port) { proc.kill(); throw new Error('Chrome DevTools 포트를 열지 못했습니다.'); }

    let target = null;
    for (let i = 0; i < 50 && !target; i++) {
        try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
        if (!target) await sleep(100);
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

    let seq = 0;
    const pending = {};
    const errors = [];
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
        if (m.method === 'Runtime.exceptionThrown') {
            const d = m.params.exceptionDetails;
            errors.push(d.exception?.description || d.text);
        }
    };
    const send = (method, params = {}) => new Promise(resolve => {
        const id = ++seq;
        pending[id] = resolve;
        ws.send(JSON.stringify({ id, method, params }));
    });

    // 페이지 안에서 식을 평가하고 결과 값을 돌려받음
    const ev = async expr => {
        const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
        if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
        return r.result.result.value;
    };
    const until = async (expr, ms = 60000) => {
        const start = Date.now();
        while (Date.now() - start < ms) {
            if (await ev(expr)) return true;
            await sleep(100);
        }
        return false;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('DOM.enable');

    const app = {
        tmp,
        errors,
        ev,
        until,
        sleep,
        // index.html을 새로 열고 웰컴 모달을 닫음 (localStorage가 비어 있어 매번 뜸)
        async load({ keepWelcome = false } = {}) {
            await send('Page.navigate', { url: 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/')) });
            const ok = await until(`location.protocol === 'file:' && document.readyState === 'complete' && typeof addMessageToDOM === 'function'`);
            if (!ok) throw new Error('index.html을 불러오지 못했습니다.');
            if (!keepWelcome) await ev(`document.getElementById('welcome-overlay').classList.remove('show')`);
        },
        // <input type="file">에 파일을 지정하고 change 이벤트를 발생시킴
        async upload(selector, file) {
            const { result: { root } } = await send('DOM.getDocument');
            const { result: { nodeId } } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
            await send('DOM.setFileInputFiles', { nodeId, files: [file] });
        },
        async screenshot(file) {
            const r = await send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
        },
        async close() {
            try { ws.close(); } catch {}
            proc.kill();
            await sleep(300);
            try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
        },
    };
    return app;
}

module.exports = { openApp, ROOT };
