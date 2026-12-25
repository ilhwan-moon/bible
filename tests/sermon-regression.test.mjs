import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { initSermon, openPane, close } from '../js/sermon-mode.js';
import { refLabel, state } from '../js/store.js';

class Element {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.childNodes = [];
    const classes = new Set();
    this.classList = {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    };
    this.style = { setProperty() {}, getPropertyValue() {}, removeProperty() {} };
    this.attributes = new Map();
  }

  get children() { return this.childNodes.filter(n => n instanceof Element); }
  get firstChild() { return this.childNodes[0]; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  set textContent(value) { this.replaceChildren(value); }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof Element) node.parent = this;
      this.childNodes.push(typeof node === 'string' ? { nodeType: 3, textContent: node } : node);
    }
  }

  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  remove() { this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  hasAttributes() { return this.attributes.size > 0; }
  addEventListener() {}
  dispatchEvent() {}
  querySelector() { return null; }
}

function setup(t) {
  const nodes = new Map();
  for (const id of ['noteDlg', 'noteBody', 'noteTitle', 'sermonPane', 'sermonBtn']) nodes.set(id, new Element('div'));
  const document = {
    cookie: '',
    createElement: tag => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    getElementById: id => nodes.get(id),
    addEventListener() {},
  };
  const setAttribute = Element.prototype.setAttribute;
  t.mock.method(Element.prototype, 'setAttribute', function (name, value) {
    setAttribute.call(this, name, value);
    if (name === 'id') nodes.set(value, this);
  });
  t.mock.method(Element.prototype, 'querySelector', selector => selector === '.sp-grip' ? new Element('div') : null);
  state.lang = 'ko';
  state.versions = ['krv'];
  const globals = { document, self: {}, innerHeight: 900, matchMedia: () => ({ matches: false }), addEventListener() {} };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  const requests = new Map();
  t.mock.method(globalThis, 'fetch', url => new Promise(resolve => requests.set(url, resolve)));
  const inserted = [];
  initSermon({
    rich: { insertHtml: html => inserted.push(html) },
    editing: () => ({ refs: [], nb: 'memo' }), passage: () => null, rangeLabel: refLabel, toast() {},
  });
  nodes.get('noteDlg').open = true;
  const resolve = async (version, verse) => {
    const finish = requests.get('data/' + version + '/43.json');
    assert.ok(finish, version + ' chapter was requested');
    finish({ ok: true, json: async () => [[verse]] });
    await setImmediate();
  };
  return { nodes, resolve, inserted };
}

test('legacy list refresh preserves existing note text and formatted nodes', t => {
  const { nodes } = setup(t);
  const ed = nodes.get('noteBody');
  const line = text => { const div = new Element('div'); div.textContent = text; return div; };
  const prose = line('기존 본문 요 1:1');
  const blank = new Element('div');
  blank.append(new Element('br'));
  const heading = line('■ 이 설교에 나온 구절');
  const item = line('- 요한복음 1장 1절');
  const continued = new Element('div');
  const bold = new Element('b');
  bold.textContent = '이어 쓴 본문';
  continued.append(bold);
  const bullet = line('- 요 1:1 다음 생각');
  const table = new Element('table');
  ed.append(prose, blank, heading, item, continued, bullet, table);
  const refresh = nodes.get('spList').onclick;
  refresh();
  refresh();
  assert.ok([prose, blank, continued, bullet, table].every((node, i) => ed.children[i] === node));
  assert.equal(ed.children.filter(node => node.textContent === heading.textContent).length, 1);
  prose.textContent = '기존 본문';
  bullet.textContent = '- 다음 생각';
  refresh();
  for (const node of [prose, blank, continued, bullet, table]) assert.ok(ed.children.includes(node));
  assert.ok(!ed.textContent.includes(heading.textContent));
});

test('changing translation reloads and inserts only the latest matching text and label', async t => {
  const { nodes, resolve, inserted } = setup(t);
  openPane({ book: 42, chapter: 1, verse: 1 });

  try {
    await resolve('krv', '한국어 본문');
    const select = nodes.get('spVer');
    const insert = nodes.get('spInsert');
    select.onchange({ target: { value: 'web' } });
    select.onchange({ target: { value: 'kjv' } });
    assert.equal(insert.disabled, true);
    insert.onclick();
    assert.deepEqual(inserted, []);
    await resolve('kjv', 'KJV text');
    await resolve('web', 'Older WEB request');
    assert.match(nodes.get('spBody').textContent, /KJV text/);
    assert.equal(insert.disabled, false);
    insert.onclick();
    assert.match(inserted[0], /KJV text.*\(KJV\)/);
  } finally { close(); }
});
