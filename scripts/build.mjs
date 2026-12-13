// js/brand.js 를 읽어 manifest, index.html 의 제목·공유 미리보기, 아이콘을 만듭니다.  node scripts/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { BRAND } from '../js/brand.js';

const root = new URL('../', import.meta.url);
const write = (name, data) => writeFileSync(new URL(name, root), data);
const attr = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

for (const lang of Object.keys(BRAND.name)) {
  write(lang === BRAND.defaultLang ? 'manifest.webmanifest' : `manifest.${lang}.webmanifest`, JSON.stringify({
    id: './', name: BRAND.name[lang], short_name: BRAND.shortName[lang], description: BRAND.description[lang], lang,
    start_url: './', scope: './', display: 'standalone', background_color: BRAND.background, theme_color: BRAND.color,
    categories: ['books', 'education', 'lifestyle'],
    icons: [192, 512].flatMap(n => ['any', 'maskable'].map(purpose => ({ src: BRAND.logo[n], sizes: `${n}x${n}`, type: 'image/png', purpose }))),
    screenshots: [['wide', '1280x720'], ['narrow', '540x960']].map(([form_factor, sizes]) => ({ src: BRAND.screenshots[form_factor], sizes, type: 'image/jpeg', form_factor, label: BRAND.name[lang] })),
  }, null, 2) + '\n');
}

const name = attr(BRAND.name[BRAND.defaultLang]), desc = attr(BRAND.description[BRAND.defaultLang]);
const head = `<!-- brand:start (scripts/build.mjs 가 js/brand.js 로 만듭니다) -->
<title>${name}</title>
<meta name="description" content="${desc}">
<meta property="og:type" content="website">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${BRAND.url}">
<meta property="og:image" content="${BRAND.url}${BRAND.logo[512]}">
<meta name="theme-color" content="${BRAND.color}">
<meta name="apple-mobile-web-app-title" content="${attr(BRAND.shortName[BRAND.defaultLang])}">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="${BRAND.logo[192]}">
<link rel="apple-touch-icon" href="${BRAND.logo[180]}">
<!-- brand:end -->`;
const html = readFileSync(new URL('index.html', root), 'utf8');
write('index.html', html.replace(/<!-- brand:start[\s\S]*?brand:end -->/, () => head));

// 아이콘: 대표 색 바탕에 흰 십자가. 직접 만든 로고를 쓸 때는 아래 부분을 지우고 icons/ 의 파일을 바꾸세요.
function png(size) {
  const bg = [1, 3, 5].map(i => parseInt(BRAND.color.slice(i, i + 2), 16));
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const cross = (u >= .47 && u < .53 && v >= .22 && v < .78) || (v >= .36 && v < .42 && u >= .31 && u < .69);
    raw.set(cross ? [255, 255, 255] : bg, y * (size * 3 + 1) + 1 + x * 3);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const [size, path] of Object.entries(BRAND.logo)) write(path, png(Number(size)));
console.log('built:', BRAND.name[BRAND.defaultLang]);
