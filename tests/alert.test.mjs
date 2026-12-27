// 예약 작업 실패 알림(scripts/ops/alert.sh): 가짜 gh·curl 로 확인하고 실제로는 아무것도 보내지 않습니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = new URL('../scripts/ops/alert.sh', import.meta.url).pathname;
function run(args, { open = '', ntfy = '', curlFails = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'alert-')), log = join(dir, 'log');
  const bin = (name, body) => { writeFileSync(join(dir, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(dir, name), 0o755); };
  bin('gh', `echo "gh $*" >> "${log}"; case "$*" in *state=open*) printf '%s' "${open}";; esac`);
  bin('curl', `echo "curl $*" >> "${log}"; exit ${curlFails ? 22 : 0}`);
  const r = spawnSync('bash', [script, ...args], { encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r', GITHUB_REPOSITORY_OWNER: 'o', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '1', NTFY_URL: ntfy } });
  return { code: r.status, out: r.stdout + r.stderr, calls: existsSync(log) ? readFileSync(log, 'utf8') : '' };
}
const ago = hours => Math.floor(Date.now() / 1000) - hours * 3600;

test('실패 알림: 처음이면 이슈를 만들어 주인에게 배정', () => {
  const r = run(['fail', '제목', '할 일']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.calls, /repos\/o\/r\/issues -f title=제목/);
  assert.match(r.calls, /assignees\[\]=o/);
  assert.doesNotMatch(r.calls, /^curl/m); // 주소가 없으면 휴대폰 알림은 건너뜀
});

test('실패 알림: 이미 열려 있으면 하루 한 번만 덧붙임', () => {
  const soon = run(['fail', '제목'], { open: `7 ${ago(2)}`, ntfy: 'https://ntfy.example/x' });
  assert.equal(soon.code, 0, soon.out);
  assert.doesNotMatch(soon.calls, /comments|title=|curl/);
  const later = run(['fail', '제목'], { open: `7 ${ago(21)}`, ntfy: 'https://ntfy.example/x' });
  assert.match(later.calls, /issues\/7\/comments/);
  assert.match(later.calls, /^curl/m);
});

test('실패 알림: 다시 되면 닫고, 열린 것이 없으면 아무것도 안 함', () => {
  assert.match(run(['ok', '제목'], { open: `7 ${ago(2)}` }).calls, /-X PATCH repos\/o\/r\/issues\/7 -f state=closed/);
  const none = run(['ok', '제목'], { ntfy: 'https://ntfy.example/x' });
  assert.equal(none.code, 0);
  assert.doesNotMatch(none.calls, /PATCH|curl/);
});

test('실패 알림: 휴대폰 알림이 안 돼도 멈추지 않고 주소를 로그에 남기지 않음', () => {
  const r = run(['fail', '제목'], { ntfy: 'https://ntfy.example/secret-topic', curlFails: true });
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.out, /secret-topic/);
});

test('유튜브 실패: 지난 3번도 모두 안 됐을 때만 실패로 끝냄', () => {
  const script = new URL('../scripts/ops/youtube-failing.sh', import.meta.url).pathname;
  const go = steps => { // steps: 새 실행부터, 지난 실행의 「유튜브 실패 표시」 결과
    const dir = mkdtempSync(join(tmpdir(), 'yt-'));
    writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash\ncase "$2" in *workflows*) printf '%s\\n' ${steps.map((_, i) => i + 1).join(' ')};; ${steps.map((s, i) => `*runs/${i + 1}/jobs) echo "${s}";;`).join(' ')} esac\n`);
    chmodSync(join(dir, 'gh'), 0o755);
    return spawnSync('bash', [script], { encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r' } });
  };
  assert.equal(go(['skipped', 'success', 'success']).status, 0);
  assert.equal(go(['success', 'success', 'skipped']).status, 0);
  assert.equal(go(['success', '', 'success']).status, 0); // 앞 단계에서 멈춰 이 단계가 없던 실행
  assert.equal(go(['success', 'success', 'success']).status, 1);
  assert.equal(go(['failure', 'success', 'success']).status, 1);
  const yml = readFileSync(new URL('../.github/workflows/church-events.yml', import.meta.url), 'utf8');
  assert.match(yml, /- name: 유튜브 실패 표시\n/); // 스크립트가 이 이름으로 찾음
});
