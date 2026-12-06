import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2]; mkdirSync(out + '/thumb', { recursive: true });
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setContent('<html><body></body></html>');
await p.addScriptTag({ type: 'module', content: readFileSync(new URL('./scenes.js', import.meta.url), 'utf8').replace('export const SCENES', 'const SCENES').replace('export function render', 'function render') + '\nwindow.SC = SCENES; window.render = render;' });
await p.waitForFunction(() => window.render);
const names = await p.evaluate(() => Object.keys(window.SC));
for (const n of names) {
  const [big, small] = await p.evaluate(n => { const c = window.render(n); const t = document.createElement('canvas'); t.width = t.height = 120; t.getContext('2d').drawImage(c, 0, 0, 120, 120); return [c.toDataURL('image/jpeg', 0.84), t.toDataURL('image/jpeg', 0.8)]; }, n);
  writeFileSync(`${out}/${n}.jpg`, Buffer.from(big.split(',')[1], 'base64'));
  writeFileSync(`${out}/thumb/${n}.jpg`, Buffer.from(small.split(',')[1], 'base64'));
}
// 한눈에 보기
const sheet = await p.evaluate(async names => { const c = document.createElement('canvas'); c.width = 1080; c.height = 810; const x = c.getContext('2d'); for (let i = 0; i < names.length; i++) { const im = window.render(names[i]); x.drawImage(im, (i % 4) * 270, Math.floor(i / 4) * 270, 270, 270); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(names[i], (i % 4) * 270 + 10, Math.floor(i / 4) * 270 + 30); } return c.toDataURL('image/jpeg', 0.85); }, names);
writeFileSync('../export/bg-sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'));
console.log(names.join(','), errs); await b.close();
