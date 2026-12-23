// ==UserScript==
// @name         MakerWorld — английское название модели
// @namespace    https://github.com/dykomenko/tampermonkey-scripts
// @version      1.0.0
// @description  Показывает английское название под русским, позволяет скопировать его и искать по словам из названия.
// @author       dykomenko
// @match        https://makerworld.com/*
// @homepageURL  https://github.com/dykomenko/tampermonkey-scripts
// @supportURL   https://github.com/dykomenko/tampermonkey-scripts/issues
// @updateURL    https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/makerworld-english-title.user.js
// @downloadURL  https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/makerworld-english-title.user.js
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const selector = '.design-detail-header .title-for-share';
  const modelPath = /^\/(ru|en)\/models\/(\d+)(?:-([^/]+))?\/?$/;
  const cache = new Map();
  let current;

  GM_addStyle(`
    .design-detail-header :has(> .mw-en-line) { flex-wrap: wrap !important; }
    .mw-en-line {
      display: flex; flex: 0 0 100%; align-items: center; flex-wrap: wrap;
      gap: 4px 9px; min-width: 0; margin-top: 5px;
      font-family: inherit;
      font-size: 14px; font-weight: 500; line-height: 1.45;
    }
    .mw-en-line .mw-en-label {
      font: 600 11px/16px system-ui; padding: 0 4px; border-radius: 4px;
      color: var(--mui-palette-colorSystem-text_primary, inherit);
      background: color-mix(in srgb, currentColor 9%, transparent);
      user-select: none;
    }
    .mw-en-line .mw-en-name {
      user-select: text; cursor: text; overflow-wrap: anywhere;
      white-space: normal; opacity: .88;
    }
    .mw-en-line button, .mw-en-line a {
      font: inherit; font-size: 13px; color: inherit; cursor: pointer;
      border: 0; background: none; padding: 2px 0; text-decoration: none;
      opacity: .78; user-select: none; letter-spacing: normal;
    }
    .mw-en-line a { text-decoration: underline; text-underline-offset: 3px; }
    .mw-en-line button:hover, .mw-en-line a:hover { opacity: 1; color: #00ae65; }
  `);

  function fromSlug(slug) {
    try { slug = decodeURIComponent(slug); } catch { return ''; }
    const words = slug.replace(/[-_]+/g, ' ').trim();
    if (!/[a-z]/i.test(words) || /[а-яё]/i.test(words)) return '';
    return words.replace(/\b(mtb|bmx|usb|led|diy|rc|3d|pla|petg|abs|tpu|stl|ssd|pc|hdmi|a1|p1s|x1c)\b/gi,
      word => word.toUpperCase()).replace(/^[a-z]/, c => c.toUpperCase());
  }

  // The author's original language can differ from English. Ask for the English edition.
  async function englishTitle(path, id) {
    if (cache.has(id)) return cache.get(id);
    try {
      const response = await fetch(path.replace(/^\/ru\//, '/en/'), {
        credentials: 'omit', headers: { 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return '';
      const url = new URL(response.url);
      const parts = url.pathname.match(modelPath);
      if (url.origin !== location.origin || parts?.[1] !== 'en' || parts[2] !== id) return '';
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (doc.documentElement.lang && !/^en\b/i.test(doc.documentElement.lang)) return '';
      const heading = doc.querySelector(selector) || doc.querySelector('.title-for-share, h1');
      const title = (heading?.textContent || doc.title.split(/\s+[—–-]\s+(?:free |3d model|makerworld)/i)[0])
        .replace(/\s+/g, ' ').trim();
      if (!heading && !/\s+[—–-]\s+(?:free |3d model)/i.test(doc.title)) return '';
      if (!/[a-z]/i.test(title) || /[а-яё]/i.test(title) || /^MakerWorld$/i.test(title)) return '';
      cache.set(id, title);
      return title;
    } catch {
      return '';
    }
  }

  // The translated chips keep the original tag in the search URL.
  function termsFor(id, name) {
    const tags = document.querySelector(`[data-trackid="${id}_design_tags"]`);
    if (!tags) return [];
    const words = ' ' + name.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
    const terms = new Set();
    for (const link of tags.querySelectorAll('a[href*="keyword="]')) {
      const keyword = new URL(link.href).searchParams.get('keyword') || '';
      const term = keyword.match(/^tag:\s*(.+)$/i)?.[1].trim().toLowerCase();
      if (term && /^[a-z0-9 ]{3,32}$/.test(term) && words.includes(' ' + term + ' ')) terms.add(term);
    }
    const list = [...terms];
    return list.filter(a => !list.some(b => a !== b && (' ' + b + ' ').includes(' ' + a + ' ')))
      .sort((a, b) => words.indexOf(' ' + a + ' ') - words.indexOf(' ' + b + ' ')).slice(0, 3);
  }

  function element(tag, text, className = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function render(state) {
    const { heading, line, name, id } = state;
    if (!name || name.toLowerCase() === heading.textContent.trim().toLowerCase()) {
      line.remove();
      return;
    }
    const terms = termsFor(id, name);
    const key = JSON.stringify([name, state.exact, terms]);
    if (key !== state.key) {
      const label = element('span', 'EN', 'mw-en-label');
      label.title = state.exact ? 'Название с английской страницы MakerWorld' : 'Слова из адреса модели';
      const text = element('span', name, 'mw-en-name notranslate');
      text.lang = 'en';
      text.translate = false;
      const copy = element('button', 'Копировать');
      copy.type = 'button';
      copy.title = 'Скопировать английское название';
      copy.setAttribute('aria-live', 'polite');
      copy.onclick = () => {
        GM_setClipboard(name, 'text');
        copy.textContent = 'Скопировано';
        setTimeout(() => { copy.textContent = 'Копировать'; }, 1400);
      };
      line.replaceChildren(label, text, copy);
      for (const term of terms) {
        const search = element('a', term, 'notranslate');
        search.href = '/ru/search/models?keyword=' + encodeURIComponent(term);
        search.title = 'Искать «' + term + '» на MakerWorld';
        search.target = '_blank';
        search.rel = 'noopener';
        line.append(search);
      }
      state.key = key;
    }
    if (line.previousElementSibling !== heading) heading.after(line);
  }

  function update() {
    const path = location.pathname;
    const parts = path.match(modelPath);
    const heading = parts?.[1] === 'ru' && (document.querySelector(selector) ||
      document.querySelector('.title-for-share, main h1'));
    if (current && (path !== current.path || current.heading !== heading)) {
      current.line.remove();
      current = null;
    }
    if (!heading) return;
    if (!current) {
      const id = parts[2];
      let slug = parts[3];
      if (!slug) {
        const canonical = document.querySelector('link[rel="canonical"]')?.href;
        const match = canonical && new URL(canonical).pathname.match(modelPath);
        if (match?.[2] === id) slug = match[3];
      }
      const state = current = {
        path, id, heading, name: fromSlug(slug || ''), line: element('div', '', 'mw-en-line'),
      };
      englishTitle(path, id).then(title => {
        if (!title || current !== state || location.pathname !== path) return;
        state.name = title;
        state.exact = true;
        render(state);
      });
    }
    render(current);
  }

  // The site replaces both model pages and their headers without a full reload.
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; update(); }, 120);
  }
  new MutationObserver(() => {
    if (current || location.pathname.startsWith('/ru/models/')) schedule();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('popstate', schedule);
  window.navigation?.addEventListener('currententrychange', schedule);
  update();
})();
