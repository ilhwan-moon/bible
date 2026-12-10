import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { VERSIONS } from '../js/data.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalogPath = 'data/church/lacc-topics.json';

test('주제별 말씀: 세 언어 제목과 모든 번역의 구절 범위', () => {
  const groups = JSON.parse(read(`../${catalogPath}`));
  assert(groups.length > 0);
  const books = new Map();
  for (const { title, refs } of groups) {
    assert.equal(title.length, 3);
    assert(title.every(label => typeof label === 'string' && label.trim()));
    assert(refs.length > 0, title[0]);
    for (const { book, chapter, verse, to = verse } of refs) {
      assert([book, chapter, verse, to].every(Number.isInteger));
      assert(book >= 0 && chapter > 0 && verse > 0 && to >= verse);
      for (const version of Object.keys(VERSIONS)) {
        const path = `../data/${version}/${book + 1}.json`;
        if (!books.has(path)) books.set(path, JSON.parse(read(path)));
        const verses = books.get(path)[chapter - 1];
        const label = `${version} ${book + 1}:${chapter}:${verse}-${to}`;
        assert(verses && to <= verses.length, label);
        assert(verses.slice(verse - 1, to).some(Boolean), label);
      }
    }
  }
});

test('주제별 말씀: 서비스 워커 설치 목록에 모듈과 데이터가 있다', () => {
  const shell = read('../sw.js').split("self.addEventListener('install'")[0];
  assert(shell.includes("'topics'"));
  assert(shell.includes(`'${catalogPath}'`));
});
