/* Languages. The source text is Russian and is also the key: $t('Russian text'). The translations are in js/lang/.
   A value replaces {name} in the text. The tail "##note" separates equal Russian words that have different translations, it does not go to the screen. */
(function (root) {
  'use strict';
  const LANGS = { ru: 'Русский', en: 'English', es: 'Español' }, DICT = {}, missing = new Set(); let lang = 'ru';
  const fill = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m) : s, bare = s => s.replace(/##.*$/, '');
  function look(key) { if (lang === 'ru') return bare(key); const s = DICT[lang] && DICT[lang].ui[key]; if (s === undefined) { missing.add(lang + ': ' + key); return bare(key); } return s; }
  const $t = (key, v) => fill(look(key), v);
  // The word for a number. Russian has three forms in "one|few|many", the other languages have two: "ball|balls".
  function $n(n, key) { const f = look(key).split('|'); return lang === 'ru' ? n % 10 === 1 && n % 100 !== 11 ? f[0] : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? f[1] : f[2] : n === 1 ? f[0] : f[1]; }
  const num = (v, d) => { const s = v.toFixed(d); return lang === 'en' ? s : s.replace('.', ','); };
  // The first language is English, whatever the browser has. A person who selected a language before or used the trainer keeps their language.
  function first() {
    let c = null; try { c = JSON.parse(root.localStorage.getItem('padel.v1')); } catch (e) { /* the storage can be closed */ } return c && LANGS[c.lang] ? c.lang : 'en';
  }
  function use(l) { lang = LANGS[l] ? l : 'en'; if (root.document) document.documentElement.lang = lang; if (root.Topics) root.Topics.use(lang); }

  /* Texts that are directly in index.html: we remember the Russian original and put in the translation. */
  let nodes = null;
  function page() {
    if (!nodes) {
      nodes = []; const ru = /[А-Яа-яЁё]/, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = w.currentNode; n; n = w.nextNode()) { if (n.nodeType === 3) { const s = n.data.trim(); if (ru.test(s) && !n.parentNode.closest('[data-keep]')) nodes.push([n, null, s]); } else for (const a of ['aria-label', 'title']) if (n.hasAttribute && n.hasAttribute(a) && ru.test(n.getAttribute(a))) nodes.push([n, a, n.getAttribute(a)]); }
    }
    for (const [n, a, s] of nodes) { if (a) n.setAttribute(a, $t(s)); else n.data = $t(s); }
  }
  const api = { LANGS, DICT, missing, $t, $n, num, use, page, first, add(l, d) { DICT[l] = d; }, get lang() { return lang; } };
  root.I18n = api; root.$t = $t; root.$n = $n; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
