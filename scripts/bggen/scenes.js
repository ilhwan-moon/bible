// 말씀 이미지 배경: 손으로 그린 듯한 자연 풍경을 캔버스로 만듭니다 (외부 사진 없음, 저작권 문제 없음)
const S = 1080;
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a);

function canvas(w = S, h = S) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function grad(ctx, stops, x0 = 0, y0 = 0, x1 = 0, y1 = S) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function radial(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
// 1차원 잡음 (능선)
function noise1(n) {
  const pts = Array.from({ length: n + 2 }, () => rnd());
  return x => { const i = Math.floor(x * n), f = x * n - i, s = f * f * (3 - 2 * f); return pts[i] * (1 - s) + pts[i + 1] * s; };
}
function ridge(octaves) {
  const ns = octaves.map(([n]) => noise1(n));
  return x => ns.reduce((sum, f, i) => sum + f(x) * octaves[i][1], 0);
}
// 2차원 값 잡음 → 구름 모양 알파
function fbm2(w, h, base, oct = 5) {
  const grids = [];
  for (let o = 0; o < oct; o++) { const n = base * 2 ** o; grids.push({ n, g: Array.from({ length: (n + 2) * (n + 2) }, () => rnd()) }); }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0, amp = 0.5, tot = 0;
    for (const { n, g } of grids) {
      const fx = x / w * n, fy = y / h * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), k = n + 2;
      const a = g[iy * k + ix], b = g[iy * k + ix + 1], c = g[(iy + 1) * k + ix], d = g[(iy + 1) * k + ix + 1];
      v += ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) * amp; tot += amp; amp *= 0.5;
    }
    out[y * w + x] = v / tot;
  }
  return out;
}
/** 구름: 잡음 값을 알파로 쓰는 층 */
function clouds(ctx, { y0 = 0, y1 = S, color = [255, 255, 255], lo = 0.5, hi = 0.75, alpha = 1, base = 3, stretch = 2.2, blur = 6, shade = null }) {
  const w = 300, h = Math.round(300 / stretch), c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), v = fbm2(w, h, base);
  for (let i = 0; i < w * h; i++) {
    const a = Math.max(0, Math.min(1, (v[i] - lo) / (hi - lo)));
    const yy = Math.floor(i / w) / h, s = shade ? 1 - shade * yy : 1;
    img.data[i * 4] = color[0] * s; img.data[i * 4 + 1] = color[1] * s; img.data[i * 4 + 2] = color[2] * s; img.data[i * 4 + 3] = a * 255 * alpha;
  }
  x.putImageData(img, 0, 0);
  ctx.save(); ctx.filter = `blur(${blur}px)`; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, -20, y0, S + 40, y1 - y0); ctx.restore();
}
function mountains(ctx, { base, amp, color, oct = [[3, 0.6], [9, 0.28], [27, 0.12]], fog = null }) {
  const f = ridge(oct);
  ctx.beginPath(); ctx.moveTo(0, S);
  for (let x = 0; x <= S; x += 3) ctx.lineTo(x, base - f(x / S) * amp);
  ctx.lineTo(S, S); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  if (fog) { ctx.save(); ctx.clip(); ctx.fillStyle = grad(ctx, [[0, 'rgba(0,0,0,0)'], [1, fog]], 0, base - amp, 0, S); ctx.fillRect(0, 0, S, S); ctx.restore(); }
}
function stars(ctx, n, { y1 = S, max = 1.6, tint = false } = {}) {
  for (let i = 0; i < n; i++) {
    const r = rnd() ** 3 * max + 0.3, x = R(0, S), y = R(0, y1);
    ctx.fillStyle = tint ? `hsla(${R(190, 240)},80%,${R(85, 100)}%,${R(0.4, 1)})` : `rgba(255,255,255,${R(0.3, 1)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (r > 1.4) { ctx.fillStyle = radial(ctx, x, y, r * 6, [[0, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12); }
  }
}
function glow(ctx, x, y, r, color) { ctx.fillStyle = radial(ctx, x, y, r, [[0, color], [1, color.replace(/[\d.]+\)$/, '0)')]]); ctx.fillRect(0, 0, S, S); }
function pine(ctx, x, base, h, color) {
  const w = h * 0.32; ctx.fillStyle = color; ctx.beginPath();
  const tiers = 7;
  ctx.moveTo(x, base - h);
  for (let i = 1; i <= tiers; i++) { const yy = base - h + (h * 0.92) * i / tiers, ww = w * (0.25 + 0.75 * i / tiers); ctx.lineTo(x + ww, yy); ctx.lineTo(x + ww * 0.45, yy - h * 0.02); }
  for (let i = tiers; i >= 1; i--) { const yy = base - h + (h * 0.92) * i / tiers, ww = w * (0.25 + 0.75 * i / tiers); ctx.lineTo(x - ww * 0.45, yy - h * 0.02); ctx.lineTo(x - ww, yy); }
  ctx.closePath(); ctx.fill();
}
function forestRow(ctx, base, hMin, hMax, gap, color) {
  for (let x = -20; x < S + 40; x += R(gap * 0.6, gap * 1.2)) pine(ctx, x, base + R(-6, 6), R(hMin, hMax), color);
  ctx.fillStyle = color; ctx.fillRect(0, base, S, S - base);
}
function grass(ctx, y0, n, colors, hMin = 20, hMax = 70) {
  for (let i = 0; i < n; i++) {
    const x = R(-10, S + 10), y = y0 + R(0, S - y0) ** 1 , h = R(hMin, hMax) * (0.4 + (y - y0) / (S - y0));
    ctx.strokeStyle = colors[Math.floor(R(0, colors.length))]; ctx.lineWidth = R(1, 2.6);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + R(-6, 6), y - h * 0.6, x + R(-14, 14), y - h); ctx.stroke();
  }
}
function rays(ctx, x, y, n, color, spread = 1.3, from = Math.PI / 2) {
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.filter = 'blur(14px)';
  for (let i = 0; i < n; i++) {
    const a = from + R(-spread / 2, spread / 2), w = R(0.015, 0.05), L = S * 1.6;
    ctx.fillStyle = color.replace('A', R(0.05, 0.16).toFixed(2));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a - w) * L, y + Math.sin(a - w) * L); ctx.lineTo(x + Math.cos(a + w) * L, y + Math.sin(a + w) * L); ctx.fill();
  }
  ctx.restore();
}
function vignette(ctx, a = 0.35) { ctx.fillStyle = radial(ctx, S / 2, S / 2, S * 0.75, [[0.55, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a})`]]); ctx.fillRect(0, 0, S, S); }
function grainy(ctx, a = 10) {
  const img = ctx.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * a; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
}
function reflect(ctx, y) { // 수면: 위쪽을 뒤집어 흐리게 비춥니다
  const c = canvas(); const x = c.getContext('2d'); x.drawImage(ctx.canvas, 0, 0);
  ctx.save(); ctx.beginPath(); ctx.rect(0, y, S, S - y); ctx.clip();
  ctx.translate(0, 2 * y); ctx.scale(1, -1); ctx.filter = 'blur(3px)'; ctx.globalAlpha = 0.75; ctx.drawImage(c, 0, 0); ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.5;
  for (let yy = y + 2; yy < S; yy += R(3, 9)) { ctx.fillStyle = `rgba(255,255,255,${R(0.02, 0.08) * (1 - (yy - y) / (S - y))})`; ctx.fillRect(R(-200, S), yy, R(80, 500), 1.5); }
  ctx.restore();
}

export const SCENES = {
  forest(ctx) { // 안개 낀 숲과 빛줄기
    ctx.fillStyle = grad(ctx, [[0, '#cfe3d4'], [0.5, '#9cc2a6'], [1, '#2f4d3a']]); ctx.fillRect(0, 0, S, S);
    glow(ctx, 760, 140, 520, 'rgba(255,248,215,0.95)');
    forestRow(ctx, 600, 260, 420, 46, 'rgba(98,138,112,0.55)');
    clouds(ctx, { y0: 380, y1: 760, color: [235, 245, 238], lo: 0.4, hi: 0.8, alpha: 0.55, base: 2, stretch: 3 });
    forestRow(ctx, 800, 260, 420, 62, 'rgba(58,96,72,0.85)');
    rays(ctx, 760, 120, 22, 'rgba(255,245,200,A)', 1.0, Math.PI * 0.62);
    forestRow(ctx, 1010, 280, 470, 120, '#1d3326');
    clouds(ctx, { y0: 760, y1: S, color: [210, 228, 214], lo: 0.45, hi: 0.85, alpha: 0.45, base: 2, stretch: 3 });
    vignette(ctx, 0.3);
  },
  sky(ctx) { // 노을 구름 하늘
    ctx.fillStyle = grad(ctx, [[0, '#24407a'], [0.45, '#7c6fb0'], [0.75, '#f2a07b'], [1, '#ffd59a']]); ctx.fillRect(0, 0, S, S);
    glow(ctx, 540, 980, 620, 'rgba(255,225,160,0.9)');
    clouds(ctx, { y0: 80, y1: 640, color: [255, 214, 196], lo: 0.5, hi: 0.72, alpha: 0.9, base: 3, stretch: 2.6, shade: 0.35 });
    clouds(ctx, { y0: 420, y1: 980, color: [255, 190, 150], lo: 0.52, hi: 0.7, alpha: 0.8, base: 3, stretch: 3.2, shade: 0.2 });
    rays(ctx, 540, 1000, 18, 'rgba(255,230,180,A)', 1.4, -Math.PI / 2);
    vignette(ctx, 0.25);
  },
  sea(ctx) { // 바다 위 해넘이
    ctx.fillStyle = grad(ctx, [[0, '#1b2f5c'], [0.35, '#5a5f9e'], [0.55, '#f29d6b'], [0.62, '#ffd38a']]); ctx.fillRect(0, 0, S, 660);
    clouds(ctx, { y0: 120, y1: 560, color: [255, 190, 170], lo: 0.56, hi: 0.74, alpha: 0.75, base: 3, stretch: 4, shade: 0.4 });
    glow(ctx, 540, 640, 300, 'rgba(255,236,190,0.95)');
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(540, 640, 46, 0, 7); ctx.fill();
    ctx.fillStyle = grad(ctx, [[0, '#3f4f86'], [0.3, '#2a3b6b'], [1, '#0d1a36']], 0, 660, 0, S); ctx.fillRect(0, 660, S, S - 660);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (let y = 664; y < S; y += R(2, 7)) { const k = (y - 660) / (S - 660), w = R(30, 140) * (1 + k * 3); ctx.fillStyle = `rgba(255,210,150,${R(0.15, 0.6) * (1 - k * 0.8)})`; ctx.fillRect(540 - w / 2 + R(-40, 40) * (1 + k * 4), y, w, 1.5 + k * 3); }
    for (let i = 0; i < 900; i++) { const y = R(662, S), k = (y - 660) / (S - 660); ctx.fillStyle = `rgba(180,190,255,${R(0.03, 0.1)})`; ctx.fillRect(R(0, S), y, R(10, 60) * (1 + k * 2), 1 + k * 2); }
    ctx.restore();
    vignette(ctx, 0.35);
  },
  mountains(ctx) { // 새벽 산맥과 운해
    ctx.fillStyle = grad(ctx, [[0, '#2b3f6b'], [0.4, '#8aa3c8'], [0.62, '#f4d1b2'], [1, '#f7e7d4']]); ctx.fillRect(0, 0, S, S);
    glow(ctx, 330, 520, 420, 'rgba(255,230,200,0.85)');
    mountains(ctx, { base: 560, amp: 300, color: '#9bb0cf', fog: 'rgba(240,226,220,0.7)' });
    clouds(ctx, { y0: 470, y1: 700, color: [250, 236, 228], lo: 0.4, hi: 0.75, alpha: 0.8, base: 2, stretch: 4 });
    mountains(ctx, { base: 700, amp: 260, color: '#6d84ab', fog: 'rgba(230,220,225,0.6)' });
    clouds(ctx, { y0: 620, y1: 860, color: [245, 238, 238], lo: 0.42, hi: 0.78, alpha: 0.75, base: 2, stretch: 4 });
    mountains(ctx, { base: 860, amp: 240, color: '#45597f', fog: 'rgba(200,200,220,0.35)' });
    mountains(ctx, { base: 1010, amp: 220, color: '#263454' });
    vignette(ctx, 0.3);
  },
  space(ctx) { // 우주, 은하수와 성운
    ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, S, S);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    clouds(ctx, { color: [120, 60, 200], lo: 0.48, hi: 0.85, alpha: 0.85, base: 3, stretch: 1, blur: 10 });
    clouds(ctx, { color: [30, 140, 220], lo: 0.55, hi: 0.9, alpha: 0.8, base: 3, stretch: 1, blur: 10 });
    clouds(ctx, { color: [240, 90, 150], lo: 0.62, hi: 0.95, alpha: 0.7, base: 4, stretch: 1, blur: 8 });
    ctx.translate(S / 2, S / 2); ctx.rotate(-0.6); ctx.translate(-S / 2, -S / 2);
    ctx.fillStyle = grad(ctx, [[0.3, 'rgba(255,240,220,0)'], [0.5, 'rgba(255,240,220,0.22)'], [0.7, 'rgba(255,240,220,0)']], 0, 0, 0, S); ctx.fillRect(-300, 0, S + 600, S);
    ctx.restore();
    stars(ctx, 2600, { max: 1.2, tint: true });
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(-0.6); for (let i = 0; i < 2200; i++) { ctx.fillStyle = `rgba(255,255,255,${R(0.2, 0.9)})`; ctx.fillRect(R(-S, S), R(-110, 110) * (rnd() + rnd()) / 2, R(0.6, 1.8), R(0.6, 1.8)); } ctx.restore();
    stars(ctx, 40, { max: 2.6 });
    vignette(ctx, 0.5);
  },
  meadow(ctx) { // 푸른 초원과 맑은 하늘
    ctx.fillStyle = grad(ctx, [[0, '#2f7fd1'], [0.5, '#8fc4f0'], [0.66, '#e6f3ff']]); ctx.fillRect(0, 0, S, S);
    clouds(ctx, { y0: 40, y1: 560, color: [255, 255, 255], lo: 0.55, hi: 0.72, alpha: 0.95, base: 3, stretch: 2.4, shade: 0.25 });
    mountains(ctx, { base: 700, amp: 120, color: '#9fc59a', oct: [[2, 0.7], [6, 0.3]], fog: 'rgba(220,240,255,0.4)' });
    mountains(ctx, { base: 800, amp: 140, color: '#6fae5a', oct: [[2, 0.8], [5, 0.2]] });
    mountains(ctx, { base: 900, amp: 150, color: '#4d9440', oct: [[2, 0.8], [4, 0.2]] });
    grass(ctx, 820, 5200, ['#3f8a35', '#5aa548', '#77bb55', '#2f6e2a'], 18, 60);
    for (let i = 0; i < 260; i++) { const y = R(840, S), x = R(0, S), r = 1.5 + (y - 840) / 60; ctx.fillStyle = ['#fff6a8', '#ffffff', '#f7b6d2', '#ffd166'][i % 4]; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    vignette(ctx, 0.2);
  },
  dawn(ctx) { // 해 뜨는 하늘과 빛 (빛, 소망)
    ctx.fillStyle = grad(ctx, [[0, '#1d2b55'], [0.45, '#6a6aa8'], [0.75, '#f6b48a'], [1, '#ffe9b8']]); ctx.fillRect(0, 0, S, S);
    clouds(ctx, { y0: 0, y1: 700, color: [70, 70, 120], lo: 0.45, hi: 0.75, alpha: 0.85, base: 3, stretch: 1.8, shade: -0.6 });
    glow(ctx, 540, 620, 520, 'rgba(255,240,200,0.9)');
    rays(ctx, 540, 560, 30, 'rgba(255,240,200,A)', 1.8, Math.PI / 2);
    mountains(ctx, { base: 930, amp: 160, color: '#3a3557', oct: [[3, 0.7], [11, 0.3]] });
    mountains(ctx, { base: 1040, amp: 120, color: '#1f1c33', oct: [[4, 0.7], [13, 0.3]] });
    vignette(ctx, 0.3);
  },
  lake(ctx) { // 고요한 호수에 비친 산
    ctx.fillStyle = grad(ctx, [[0, '#14254a'], [0.35, '#3f5f9a'], [0.58, '#e7b99c']], 0, 0, 0, 620); ctx.fillRect(0, 0, S, 620);
    stars(ctx, 220, { y1: 300, max: 1.2 });
    glow(ctx, 760, 560, 360, 'rgba(255,220,180,0.7)');
    mountains(ctx, { base: 620, amp: 330, color: '#3d4f78', oct: [[2, 0.6], [7, 0.3], [21, 0.1]], fog: 'rgba(230,190,170,0.4)' });
    forestRow(ctx, 620, 40, 90, 16, '#152035');
    reflect(ctx, 620);
    ctx.fillStyle = 'rgba(10,20,45,0.25)'; ctx.fillRect(0, 620, S, S - 620);
    vignette(ctx, 0.35);
  },
  aurora(ctx) { // 눈 덮인 산과 오로라
    ctx.fillStyle = grad(ctx, [[0, '#030a1c'], [0.6, '#0b2a44'], [1, '#0f3b4f']]); ctx.fillRect(0, 0, S, S);
    stars(ctx, 900, { y1: 700, max: 1.4 });
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.filter = 'blur(18px)';
    for (let band = 0; band < 3; band++) {
      const f = ridge([[2, 0.6], [5, 0.3], [13, 0.1]]), y = 220 + band * 110, hue = [150, 170, 280][band];
      for (let x = 0; x < S; x += 4) { const yy = y + (f(x / S) - 0.5) * 360, h = R(120, 300); ctx.fillStyle = grad(ctx, [[0, `hsla(${hue},90%,60%,0)`], [0.7, `hsla(${hue},90%,62%,${band === 2 ? 0.12 : 0.28})`], [1, `hsla(${hue},95%,70%,0)`]], 0, yy - h, 0, yy + 20); ctx.fillRect(x, yy - h, 5, h + 20); }
    }
    ctx.restore();
    mountains(ctx, { base: 760, amp: 320, color: '#cfdced', oct: [[3, 0.6], [9, 0.3], [27, 0.1]], fog: 'rgba(60,90,130,0.85)' });
    mountains(ctx, { base: 900, amp: 160, color: '#8ea6c2', fog: 'rgba(20,40,70,0.8)' });
    forestRow(ctx, 980, 80, 200, 26, '#06121f');
    vignette(ctx, 0.4);
  },
  wheat(ctx) { // 황금빛 밀밭 (추수)
    ctx.fillStyle = grad(ctx, [[0, '#5b7fb8'], [0.4, '#e9c29a'], [0.58, '#ffe0a3']]); ctx.fillRect(0, 0, S, S);
    clouds(ctx, { y0: 60, y1: 480, color: [255, 226, 200], lo: 0.55, hi: 0.75, alpha: 0.8, base: 3, stretch: 3, shade: 0.3 });
    glow(ctx, 300, 600, 460, 'rgba(255,236,180,0.95)');
    mountains(ctx, { base: 640, amp: 60, color: '#b59a6a', oct: [[3, 1]], fog: 'rgba(255,230,180,0.6)' });
    ctx.fillStyle = grad(ctx, [[0, '#d9a548'], [1, '#8a5a1c']], 0, 640, 0, S); ctx.fillRect(0, 640, S, S - 640);
    grass(ctx, 640, 7000, ['#e7b75a', '#f2cf7a', '#c8923a', '#b37b2a', '#ffe09a'], 14, 90);
    for (let i = 0; i < 380; i++) { const y = R(700, S), x = R(0, S), k = (y - 640) / 440; ctx.fillStyle = `rgba(255,222,140,${R(0.5, 0.9)})`; ctx.beginPath(); ctx.ellipse(x, y - 40 * k, 3 + 5 * k, 9 + 16 * k, R(-0.4, 0.4), 0, 7); ctx.fill(); }
    rays(ctx, 300, 600, 16, 'rgba(255,240,200,A)', 1.6, -Math.PI * 0.2);
    vignette(ctx, 0.25);
  },
  moon(ctx) { // 밤바다와 달
    ctx.fillStyle = grad(ctx, [[0, '#060b1f'], [0.6, '#1a2a55'], [0.66, '#243a6b']], 0, 0, 0, 700); ctx.fillRect(0, 0, S, 700);
    stars(ctx, 600, { y1: 680, max: 1.5 });
    clouds(ctx, { y0: 300, y1: 640, color: [120, 140, 190], lo: 0.6, hi: 0.8, alpha: 0.5, base: 3, stretch: 4 });
    glow(ctx, 700, 260, 380, 'rgba(210,225,255,0.55)');
    ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(700, 260, 70, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(180,170,150,0.25)'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(700 + R(-45, 45), 260 + R(-45, 45), R(6, 18), 0, 7); ctx.fill(); }
    ctx.fillStyle = grad(ctx, [[0, '#1c2d58'], [1, '#050a1a']], 0, 700, 0, S); ctx.fillRect(0, 700, S, S - 700);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (let y = 702; y < S; y += R(2, 6)) { const k = (y - 700) / 380, w = R(20, 90) * (1 + k * 2); ctx.fillStyle = `rgba(220,230,255,${R(0.15, 0.55) * (1 - k * 0.7)})`; ctx.fillRect(700 - w / 2 + R(-30, 30) * (1 + k * 3), y, w, 1.2 + k * 2.5); }
    ctx.restore();
    vignette(ctx, 0.45);
  },
  waterfall(ctx) { // 계곡과 시냇물 (생수의 강)
    ctx.fillStyle = grad(ctx, [[0, '#d7ece6'], [0.5, '#7fb4a1'], [1, '#1f3d36']]); ctx.fillRect(0, 0, S, S);
    glow(ctx, 540, 120, 520, 'rgba(255,255,235,0.9)');
    mountains(ctx, { base: 520, amp: 240, color: 'rgba(90,140,120,0.6)', fog: 'rgba(220,240,232,0.6)' });
    // 양쪽 절벽
    for (const side of [-1, 1]) {
      const f = ridge([[4, 0.6], [12, 0.4]]);
      ctx.beginPath(); ctx.moveTo(side < 0 ? 0 : S, 0);
      for (let y = 0; y <= S; y += 4) { const w = 330 + f(y / S) * 120 - y * 0.05; ctx.lineTo(side < 0 ? w : S - w, y); }
      ctx.lineTo(side < 0 ? 0 : S, S); ctx.closePath(); ctx.fillStyle = grad(ctx, [[0, '#2f5a4a'], [1, '#14281f']], 0, 0, 0, S); ctx.fill();
      for (let i = 0; i < 40; i++) pine(ctx, side < 0 ? R(0, 300) : R(780, S), R(60, 700), R(60, 160), 'rgba(15,40,30,0.9)');
    }
    // 폭포
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.filter = 'blur(2px)';
    for (let i = 0; i < 260; i++) { const x = 540 + R(-34, 34) * (1 + rnd() * 0.5), y0 = R(300, 380); ctx.strokeStyle = `rgba(235,250,255,${R(0.08, 0.3)})`; ctx.lineWidth = R(1, 4); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + R(-6, 6), R(760, 860)); ctx.stroke(); }
    ctx.restore();
    clouds(ctx, { y0: 700, y1: S, color: [235, 248, 245], lo: 0.35, hi: 0.8, alpha: 0.7, base: 2, stretch: 2 });
    vignette(ctx, 0.35);
  },
};

export function render(name, s = 7) {
  seed = s;
  const c = canvas(), ctx = c.getContext('2d');
  SCENES[name](ctx);
  grainy(ctx, 8);
  return c;
}
