// JBCH 단상 공개 목록의 제목·날짜·링크·사진 주소만 수집합니다. 본문·사진 파일은 저장하지 않습니다.
import { writeFile, mkdir } from 'node:fs/promises';

const origin = 'https://jbch.org';
const base = `${origin}/ko/mcontent/`;
const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');
const page = async (url, init) => {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
};

const html = await page(`${base}process.php`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ mode: 'loadBoardMcontent', cId: '437', keyword: '', start: '0', length: '12' })
});
if (!html.startsWith('@@ok@@')) throw new Error('단상 목록 응답 형식이 바뀌었습니다.');
const cards = [...html.matchAll(/<div class='col-3 post post_(\d+)[\s\S]*?(?=<div class='col-3 post post_|@@$)/g)].map(m => {
  const date = m[0].match(/<h7[^>]*>(\d{4}-\d{2}-\d{2})<\/h7>/)?.[1];
  const image = m[0].match(/background-image:url\('([^']+)'\)/)?.[1] || '';
  return date ? { id: m[1], date, image: /^https:\/\/common\.jbch\.org\//.test(image) ? image : '' } : null;
}).filter(Boolean);
if (cards.length < 4) throw new Error('단상 목록을 충분히 읽지 못했습니다.');
const items = await Promise.all(cards.map(async ({ id, date, image }) => {
  const html = await page(`${base}view.php?bbsUid=${id}&cId=437`);
  const title = decode(html.match(/<meta property='og:title' content='([^']*)'/)?.[1] || '').replace(/^단상[_\s]*\d+\s*/, '').trim();
  if (!title) throw new Error(`단상 ${id} 제목을 읽지 못했습니다.`);
  return { id, title, date, image, url: `${base}view.php?bbsUid=${id}&cId=437` };
}));
await mkdir('data', { recursive: true });
await writeFile('data/meditations.json', JSON.stringify({ source: `${base}list.php?cId=437`, updated: new Date().toISOString(), items }, null, 2) + '\n');
console.log(`단상 메타데이터 ${items.length}개 저장`);
