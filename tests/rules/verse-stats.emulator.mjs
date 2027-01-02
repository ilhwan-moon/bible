// 실행: Firestore 에뮬레이터를 127.0.0.1:8924 에 띄우고 firebase-admin 을 설치한 뒤
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8924 GCLOUD_PROJECT=demo-sec node tests/rules/verse-stats.emulator.mjs (npm test 에는 포함되지 않음, 가짜 데이터)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const P = 'demo-sec', H = 'http://127.0.0.1:8924', B = `${H}/v1/projects/${P}/databases/(default)/documents`;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = uid => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, user_id: uid, aud: P, iss: `https://securetoken.google.com/${P}`, iat: 1, exp: 9999999999 })}.`;
const V = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { mapValue: { fields: F(v) } };
const F = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, V(v)]));
const call = async (t, m, url, body) => { const r = await fetch(url, { method: m, headers: t ? { authorization: 'Bearer ' + t } : {}, body: body && JSON.stringify(body) }); return [r.status, await r.text()]; };
let fail = 0; const ok = (n, c) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) fail++; };

await call('owner', 'DELETE', `${H}/emulator/v1/projects/${P}/databases/(default)/documents`);
const [s] = await call('owner', 'PUT', `${H}/emulator/v1/projects/${P}:securityRules`, { rules: { files: [{ name: 'f', content: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') }] } });
ok('규칙 올리기', s === 200);
// 본인 계정으로 저장한 것을 세는 프로그램이 실제로 셉니다
const hl = { '42.3.16': { c: 'yellow', t: 1 } };
for (const [uid, verseCount] of [['a', true], ['b', true], ['c', true], ['d', false]])
  ok(`${uid} 자기 기록 저장`, (await call(tok(uid), 'PATCH', `${B}/users/${uid}`, { fields: F({ state: { verseCount, hl: uid === 'c' ? { ...hl, '42.3.17': { c: 'blue', t: 1 } } : hl } }) }))[0] === 200);
execFileSync(process.execPath, [new URL('../../scripts/verse-counts.mjs', import.meta.url).pathname], { stdio: 'inherit' });
const all = `${B}/verseStats/all`, got = await call(tok('z'), 'GET', all);
ok('로그인한 사람은 숫자를 읽음', got[0] === 200);
ok('끈 사람은 빼고 3명, 한 명뿐인 구절은 없음', JSON.parse(got[1]).fields?.c.stringValue === '{"42.3":{"16":3}}');
ok('로그인 전에는 읽지 못함', (await call(null, 'GET', all))[0] === 403);
ok('쓰기 거절', (await call(tok('a'), 'PATCH', all, { fields: F({ c: '{}' }) }))[0] === 403);
ok('지우기 거절', (await call(tok('a'), 'DELETE', all))[0] === 403);
ok('다른 이름으로 만들기 거절', (await call(tok('a'), 'PATCH', `${B}/verseStats/x`, { fields: F({ c: '{}' }) }))[0] === 403);
ok('목록 거절', (await call(tok('a'), 'GET', `${B}/verseStats`))[0] === 403);
ok('남의 기록은 여전히 읽지 못함', (await call(tok('a'), 'GET', `${B}/users/b`))[0] === 403);
process.exit(fail ? 1 : 0);
