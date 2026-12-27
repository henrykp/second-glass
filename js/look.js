/* Theme, contrast and saturation. It loads in <head>, so that the page does not flash with another theme.
   Contrast and saturation are stored separately for the light and dark themes. */
(function (root) {
  'use strict';
  const el = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)'), more = matchMedia('(prefers-contrast: more)');
  let cfg = {}; try { cfg = JSON.parse(localStorage.getItem('padel.v1')) || {}; } catch (e) { /* the storage can be closed */ }
  // data-theme is set by the page that contains the trainer (a Claude artifact). We only read it: this is the "system" theme. Our own mark is data-tone.
  const host = () => el.dataset.theme;
  const theme = c => c.theme === 'light' || c.theme === 'dark' ? c.theme : host() === 'light' || host() === 'dark' ? host() : dark.matches ? 'dark' : 'light';
  const of = c => { const l = (c.look || {})[theme(c)] || {}; return { more: l.more === undefined ? more.matches : l.more, calm: !!l.calm }; };
  function apply(c) {
    cfg = c || cfg; const t = theme(cfg), l = of(cfg); el.dataset.tone = t; el.dataset.contrast = l.more ? 'more' : 'normal'; el.toggleAttribute('data-calm', l.calm);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#1d2126' : '#ffffff';
  }
  const set = (c, k, v) => { const t = theme(c); c.look = { ...c.look, [t]: { ...(c.look || {})[t], [k]: v } }; apply(c); };
  dark.addEventListener('change', () => apply()); more.addEventListener('change', () => apply());
  new MutationObserver(() => apply()).observe(el, { attributes: true, attributeFilter: ['data-theme'] });
  root.Look = { apply, set, of, theme }; apply();
})(self);
