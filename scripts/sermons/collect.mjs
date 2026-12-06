// 생명의말씀선교회 홈페이지(jbch.org) 설교 목록에서 본문(성경 구절)이 적힌 설교를 모아
// 성경 권·장별로 data/sermons/b{권}.json 에 나눠 저장합니다. 영상은 링크(유튜브 아이디)만 남깁니다.
// 쓰는 법: node scripts/sermons/collect.mjs            (전체: 주일·수요 2001년부터 + 권별연구)
//          node scripts/sermons/collect.mjs --recent   (지난해·올해 주일·수요만 다시 받아 더하기, 매일 자동 실행용)
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { parseSermonRef } from './ref.mjs';

const ROOT = new URL('../../data/sermons/', import.meta.url);
const SITE = 'https://www.jbch.org/ko/sermon/';
const recent = process.argv.includes('--recent');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = { 'user-agent': 'Mozilla/5.0 (DailyBible sermon index; +https://ilhwan-moon.github.io/bible/)' };

async function post(body) {
  await sleep(700); // 선교회 서버에 부담을 주지 않도록 천천히
  const r = await fetch(SITE + 'process.php', { method: 'POST', headers: { ...UA, 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: new URLSearchParams(body) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const parts = (await r.text()).split('@@');
  return parts[1] === 'ok' ? parts[2] : '';
}

const strip = s => s.replace(/<[^>]+>/g, '').replace(/&bull;/g, '•').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** 목록 HTML → [{id(psId), cat, yt, title, date, ref, by}] */
function items(html, kind) {
  const out = [];
  for (const box of html.split(/<div class='box'>/).slice(1)) {
    const ps = box.match(/view\.php\?psId=(\d+)&cId=(\d+)/); if (!ps) continue;
    const yt = box.match(/img\.youtube\.com\/vi\/([\w-]{11})\//)?.[1] || '';
    const title = strip(box.match(/<h6[^>]*>([\s\S]*?)<\/h6>/)?.[1] || '');
    const date = strip(box.match(/<h7[^>]*text-danger[^>]*>([\s\S]*?)<\/h7>/)?.[1] || '');
    const meta = [...box.matchAll(/<h7[^>]*text-black-50[^>]*>([\s\S]*?)<\/h7>/g)].map(m => strip(m[1])).filter(x => x && x !== '•');
    const by = meta.find(x => /(목사|전도사|선교사|장로|교수|형제|자매)$/.test(x)) || '';
    const ref = meta.find(x => x !== by) || '';
    const tags = [...box.matchAll(/class='mr-5 tag[^']*'>#([^<]+)</g)].map(m => m[1].trim());
    out.push({ id: Number(ps[1]), cat: Number(ps[2]), yt, title, date: fixDate(date), ref, by, kind, tags });
  }
  return out;
}
function fixDate(d) { const m = d.match(/^(\d{2})\.(\d{1,2})\.(\d{1,2})$/); if (!m) return ''; const y = Number(m[1]); return `${y > 70 ? 19 : 20}${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; }

async function byYear(cId, kind, from, to) {
  const all = [];
  for (let y = to; y >= from; y--) {
    const html = await post({ mode: 'loadSermonInYear', cId, keyword: '', eyear: y, syear: y, start: 0, length: 400, lengthInCat: 400, order_column: 'maded', order_dir: 'desc' });
    const got = items(html, kind); all.push(...got); console.log(kind, y, got.length);
  }
  return all;
}
async function series(cId, kind) {
  // 묶음(권별·주제·인물 연구)의 하위 목록 번호는 묶음 목록 안의 「더보기」 링크에 있습니다
  const html = await post({ mode: 'loadSermonInSeries', cId, sw_all: 1, keyword: '', start: 0, length: 200, order_column: 'maded', order_dir: 'desc' });
  const cats = [...new Set([...html.matchAll(/kind_li\.php\?cId=(\d+)/g)].map(m => Number(m[1])))];
  const all = [];
  for (const cat of cats) {
    for (let start = 0; start < 2000; start += 200) {
      const got = items(await post({ mode: 'loadSermonToRight', cId: cat, catId: '', start, length: 200, order_column: 'created', order_dir: 'asc' }), kind);
      all.push(...got); if (got.length < 200) break;
    }
    console.log(kind, cat, all.length);
  }
  return all;
}

// 이미 모은 것 읽기 (psId 기준으로 합칩니다)
const known = new Map();
if (existsSync(ROOT)) for (const f of readdirSync(ROOT)) if (/^b\d+\.json$/.test(f)) for (const s of JSON.parse(readFileSync(new URL(f, ROOT))).s) known.set(s.id, s);
const year = new Date().getFullYear();
// 조각 말씀(짧은 영상, cId=528): 전체가 한 번에 옵니다
async function pieces() {
  const got = items(await post({ mode: 'loadSermon', cId: 528, sId: '', sw_all: '', keyword: '', nation_code: '', start: 0, length: 3000, selYear: '', eyear: '', order_column: 'opened', order_dir: 'desc', op_ordertag: 1 }), 'piece');
  console.log('piece', got.length);
  return got;
}
const fresh = (await pieces()).concat(recent
  ? [...await byYear(3, 'sun', year - 1, year), ...await byYear(4, 'wed', year - 1, year)]
  : process.argv.includes('--series') ? [...await series(216, 'book'), ...await series(224, 'topic'), ...await series(240, 'person')] : [...await byYear(3, 'sun', 2001, year), ...await byYear(4, 'wed', 2001, year), ...await series(216, 'book'), ...await series(224, 'topic'), ...await series(240, 'person')]);

// 조각 말씀은 본문이 없는 것이 많아, 주제(#태그)와 함께 따로 모두 남깁니다 (주제별 말씀에 씀)
const allPieces = fresh.filter(it => it.kind === 'piece' && it.yt).map(it => ({ id: it.id, yt: it.yt, t: it.title, d: it.date, r: it.ref, by: it.by, tg: it.tags }));
let skipped = 0;
for (const it of fresh) {
  const refs = parseSermonRef(it.ref) .concat(it.kind === 'book' && !it.ref ? parseSermonRef(it.title) : []);
  if (!refs.length) { skipped++; continue; }
  known.set(it.id, { id: it.id, cat: it.cat, yt: it.yt, t: it.title, d: it.date, r: it.ref || it.title, by: it.by, k: it.kind, refs, ...(it.tags.length ? { tg: it.tags } : {}) });
}

// 유튜브에서 지워졌거나 비공개로 바뀐 영상 빼기: 날마다 일부(--check N편)씩 돌아가며 확인합니다
// (유튜브 공식 oEmbed 주소: 있으면 200, 퍼가기만 막혀 있으면 401 = 있음, 없으면 400/404)
const GONE = new URL('gone.json', ROOT);
const gone = new Set(existsSync(GONE) ? JSON.parse(readFileSync(GONE)) : []);
const checkN = Number(process.argv[process.argv.indexOf('--check') + 1]) || 0;
if (process.argv.includes('--check') && checkN) {
  const ids = [...new Set([...known.values()].map(s => s.yt).concat(allPieces.map(p => p.yt)).filter(Boolean))].sort();
  const day = Math.floor(Date.now() / 86400000), from = (day * checkN) % Math.max(ids.length, 1);
  const slice = ids.concat(ids).slice(from, from + Math.min(checkN, ids.length));
  let removed = 0;
  for (const id of slice) {
    await sleep(150);
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { headers: UA });
      if (r.status === 400 || r.status === 404 || r.status === 403) { gone.add(id); removed++; }
    } catch {}
  }
  console.log('checked', slice.length, 'gone', removed);
}
for (const [k, s] of known) if (gone.has(s.yt)) known.delete(k);
for (let i = allPieces.length - 1; i >= 0; i--) if (gone.has(allPieces[i].yt)) allPieces.splice(i, 1);

// 권별 파일로 나누기: 각 설교는 걸친 모든 권에 들어갑니다
mkdirSync(ROOT, { recursive: true });
const books = Array.from({ length: 66 }, () => []);
for (const s of known.values()) for (const b of new Set(s.refs.map(r => r[0]))) books[b].push(s);
const counts = {};
books.forEach((list, b) => {
  list.sort((a, c) => (c.d || '').localeCompare(a.d || ''));
  counts[b] = list.length;
  writeFileSync(new URL(`b${b}.json`, ROOT), JSON.stringify({ b, s: list }));
});
writeFileSync(GONE, JSON.stringify([...gone].sort()));
writeFileSync(new URL('pieces.json', ROOT), JSON.stringify({ s: allPieces }));
writeFileSync(new URL('index.json', ROOT), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), total: known.size, counts }));
console.log('total', known.size, 'new/updated', fresh.length - skipped, 'no ref', skipped);
