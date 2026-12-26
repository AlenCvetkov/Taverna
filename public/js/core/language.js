import { english } from './english.js';

const original = new WeakMap();
const attributes = ['title', 'placeholder', 'aria-label', 'alt'];
const keys = Object.keys(english).sort((a, b) => b.length - a.length);
const pattern = new RegExp('(?<![Ѐ-ӿ])(?:' +
  keys.map(key => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![Ѐ-ӿ])', 'gu');

export function translate(value, language = globalThis.document?.documentElement?.lang ?? 'mk') {
  if (language === 'mk') return value;
  if (Object.hasOwn(english, value)) return english[value];
  return value.replace(pattern, match => english[match]);
}

export const ask = message => confirm(translate(message));
export const requestText = (message, initial) => prompt(translate(message), initial);
export const notifyUser = message => alert(translate(message));

// Keep the original UI copy on the node so toggling never rebuilds forms or resets a draft.
function update(node, attr = '') {
  const current = attr ? node.getAttribute(attr) : node.data;
  if (!current) return;
  const cache = original.get(node);
  const previous = cache?.[attr];
  const source = previous?.shown === current ? previous.source : current;
  if (!/[Ѐ-ӿ]/.test(source)) return;
  const shown = translate(source);
  if (shown === current) return;
  original.set(node, { ...cache, [attr]: { source, shown } });
  if (attr) node.setAttribute(attr, shown);
  else node.data = shown;
}

function render(node) {
  if (node.nodeType === 3) return update(node);
  if (node.nodeType !== 1 || node.matches('script,style,textarea,[translate="no"]')) return;
  for (const attr of attributes) if (node.hasAttribute(attr)) update(node, attr);
  for (const child of node.childNodes) render(child);
}

const flags = {
  en: '<svg viewBox="0 0 60 36" aria-hidden="true"><path fill="#012169" d="M0 0h60v36H0z"/><path stroke="white" stroke-width="8" d="m0 0 60 36M0 36 60 0"/><path stroke="#c8102e" stroke-width="3" d="m0 0 60 36M0 36 60 0"/><path stroke="white" stroke-width="12" d="M30 0v36M0 18h60"/><path stroke="#c8102e" stroke-width="7" d="M30 0v36M0 18h60"/></svg>',
  mk: '<svg viewBox="0 0 60 36" aria-hidden="true"><path fill="#ce2028" d="M0 0h60v36H0z"/><path fill="#ffe600" d="M30 18 0 0h9L30 18 26 0h8L30 18 51 0h9L30 18 60 14v8L30 18 60 36h-9L30 18 34 36h-8L30 18 9 36H0L30 18 0 22v-8Z"/><circle cx="30" cy="18" r="6.5" stroke="#ce2028" stroke-width="2" fill="#ffe600"/></svg>'
};

export function initLanguage() {
  const root = document.documentElement;

  function choose(lang) {
    root.lang = lang;
    try { localStorage.setItem('taverna-language', lang); } catch {}
    for (const button of document.querySelectorAll('.language-switch button'))
        button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    render(document.querySelector('title'));
    render(document.body);
  }
  function populate(bar) {
    for (const [lang, flag] of Object.entries(flags)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.lang = lang;
      button.title = lang === 'en' ? 'English' : 'Македонски';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(lang === root.lang));
      button.innerHTML = flag;
      button.onclick = () => choose(lang);
      bar.append(button);
    }
  }
  document.querySelectorAll('.language-switch').forEach(populate);
  let initial = 'en';
  try { if (localStorage.getItem('taverna-language') === 'mk') initial = 'mk'; } catch {}
  choose(initial);
  // Pages, validation messages and live updates are inserted asynchronously.
  new MutationObserver(records => {
    for (const record of records) {
      const target = record.target;
      const parent = target.nodeType === 3 ? target.parentElement : target;
      if (!target.isConnected || parent?.closest('[translate="no"],textarea,script,style')) continue;
      if (record.type === 'attributes') update(target, record.attributeName);
      else if (record.type === 'characterData') update(target);
      else for (const child of record.addedNodes) {
        if (child.nodeType === 1)
          child.querySelectorAll('.language-switch:empty').forEach(populate);
        render(child);
      }
    }
  }).observe(document.body, {
    subtree: true, childList: true, characterData: true, attributeFilter: attributes
  });
}
