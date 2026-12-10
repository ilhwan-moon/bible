// 현재 앱 화면으로 가이드 영상 프레임 생성: node scripts/guide/record.mjs <앱 폴더> <출력 폴더>
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const app = resolve(process.argv[2] || '.');
const out = resolve(process.argv[3] || './guide-frames');
mkdirSync(`${out}/frames`, { recursive: true });
const port = 8797, debug = 9477;
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '-d', app], { stdio: 'ignore' });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${mkdtempSync(`${tmpdir()}/bible-guide-`)}`,
  '--no-first-run', '--hide-scrollbars', '--lang=ko-KR', '--accept-lang=ko-KR', 'about:blank'
], { stdio: 'ignore' });
let ws, serial = 0, frame = 0, elapsed = 0;
const pending = new Map(), frames = [];
const send = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++serial, { resolve, reject }); ws.send(JSON.stringify({ id: serial, method, params }));
});
const ev = async expression => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || expression);
  return result.result.value;
};
const until = async (expression, label) => {
  for (let i = 0; i < 100; i++) { if (await ev(expression).catch(() => false)) return; await sleep(200); }
  throw new Error(`${label} 화면을 찾지 못했습니다.`);
};
const click = async selector => {
  if (!await ev(`document.querySelector(${JSON.stringify(selector)})?.click(),!!document.querySelector(${JSON.stringify(selector)})`)) throw new Error(`${selector} 단추 없음`);
  await sleep(400);
};
const focus = async selector => {
  const found = await ev(`(()=>{const x=document.querySelector(${JSON.stringify(selector)});if(!x)return false;x.scrollIntoView({block:'center'});scrollBy(0,-70);return true})()`);
  if (!found) throw new Error(`${selector} 영역 없음`);
  await sleep(500);
};
const shot = async (caption, selector, seconds = 4) => {
  if (selector) await focus(selector);
  await ev(`(()=>{let x=document.getElementById('guideCaption');if(!x){x=document.createElement('div');x.id='guideCaption';x.style.cssText='position:fixed;z-index:999999;left:12px;right:12px;bottom:88px;padding:12px 14px;border-radius:14px;background:rgba(15,24,37,.91);color:white;font:700 20px/1.35 -apple-system,Pretendard,sans-serif;text-align:center;white-space:pre-line;pointer-events:none;box-shadow:0 4px 20px #0005';document.body.append(x)}x.textContent=${JSON.stringify(caption)}})()`);
  await sleep(300);
  const path = `${out}/frames/${String(++frame).padStart(3, '0')}.png`;
  const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(path, Buffer.from(png.data, 'base64'));
  frames.push([path, elapsed]); elapsed += seconds * 1000;
  frames.push([path, elapsed - 50]);
};

try {
  let page;
  for (let i = 0; i < 80 && !page; i++) { await sleep(250); page = await fetch(`http://127.0.0.1:${debug}/json`).then(r => r.json()).then(x => x.find(y => y.type === 'page'), () => null); }
  if (!page) throw new Error('녹화용 브라우저를 열지 못했습니다.');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => ws.onopen = resolve);
  ws.onmessage = message => { const data = JSON.parse(message.data); if (data.id && pending.has(data.id)) { const item = pending.get(data.id); pending.delete(data.id); data.error ? item.reject(new Error(data.error.message)) : item.resolve(data.result); } };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.setBypassServiceWorker', { bypass: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?demo=reset` });
  await until(`!!document.querySelector('#todayBox .meditation-card')`, '오늘');
  await ev(`document.querySelector('#demoBar').style.display='none'`);
  await ev(`document.querySelector('#tourDlg[open] #tourSkip')?.click()`);
  await ev(`localStorage.setItem('dailybible.tour','done')`);
  await sleep(500);
  await shot('매일 성경\n오늘의 말씀과 이어 읽기', '#todayBox .hero', 5);
  await shot('이번 주 읽을 곳을\n요일별로 확인하세요', '#todayBox .rd-head', 5);
  await shot('교회 소식과\n주일 말씀 영상을 만납니다', '#todayBox .church-feed', 5);
  await shot('교회 소식 아래 단상 카드\n사진을 눌러 원문 읽기', '#todayBox .meditations', 5);
  await shot('이번 주 교회학교 공과도\n오늘 화면에서 바로 열어요', '#todayBox .school', 5);
  await click('#tabbar [data-view="read"]');
  await shot('읽기 상단에서 성경을 고르고\n책갈피와 최근 장으로 이동', '#bookmarkShortcuts', 5);
  await shot('글자 크기·뜻·메모·필기를\n상단에서 조절하세요', '.read-tools', 5);
  await click('#text .verse[data-v="1"] .num');
  await shot('절을 누르면 형광펜·메모·노트\n질문과 절 책갈피', '#selbar', 5);
  await ev(`document.querySelector('#selClose')?.click()`);
  await click('#tabbar [data-view="progress"]');
  await shot('현황에서 교회 묵상 일정표와\n읽음 기록을 확인하세요', '#planner', 5);
  await click('#tabbar [data-view="mine"]');
  await shot('내 기록에서 노트·책갈피\n질문과 단어장을 모아 봅니다', '#notesDlg', 5);
  await click('#tabbar [data-view="search"]');
  await shot('검색에서 말씀을 찾아\n바로 읽기로 이동하세요', '#searcher', 5);
  await click('#tabbar [data-view="today"]');
  await click('#openSettings');
  await shot('설정에서 로그인하고\n사용법을 다시 볼 수 있습니다', '#openHelp', 5);
  writeFileSync(`${out}/frames.json`, JSON.stringify(frames));
  console.log(`${frame} scenes, ${elapsed / 1000} seconds`);
} finally {
  ws?.close(); chrome.kill(); server.kill();
}
