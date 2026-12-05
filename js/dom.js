export const $ = id => document.getElementById(id);

/** el('button', {class:'x', onclick}, '글') — 글은 항상 textContent 로 들어갑니다. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node[k] = v;
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

export function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => new Option(label, v)));
  select.value = String(value);
}
