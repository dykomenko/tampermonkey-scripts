// ==UserScript==
// @name         Hexlet My: middle-click lesson rows
// @namespace    local.codex.hexlet
// @version      1.0.0
// @description  Opens Hexlet lesson rows from /my progress modals in a new tab with the middle mouse button.
// @author       dykomenko
// @match        https://ru.hexlet.io/my*
// @homepageURL  https://github.com/dykomenko/tampermonkey-scripts
// @supportURL   https://github.com/dykomenko/tampermonkey-scripts/issues
// @updateURL    https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/hexlet-middle-click-lessons.user.js
// @downloadURL  https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/hexlet-middle-click-lessons.user.js
// @run-at       document-start
// @grant        GM_openInTab
// ==/UserScript==

(function () {
  'use strict';

  const LESSON_LINK_SELECTOR = 'a[href*="/courses/"][href*="/lessons/"]';
  const INTERACTIVE_SELECTOR = [
    'a[href]',
    'button',
    'input',
    'select',
    'textarea',
    'label',
    '[role="button"]',
    '[contenteditable="true"]',
  ].join(',');

  const lessonUnitPath = /^\/courses\/[^/?#]+\/lessons\/[^/?#]+\/(?:theory_unit|quiz_unit|exercise_unit)\/?$/;

  function asElement(target) {
    if (target && target.nodeType === 1 && typeof target.closest === 'function') {
      return target;
    }

    return target && target.parentElement ? target.parentElement : null;
  }

  function parseSameOriginUrl(href) {
    try {
      const url = new URL(href, window.location.origin);
      return url.origin === window.location.origin ? url : null;
    } catch (_error) {
      return null;
    }
  }

  function getLessonUrlFromRow(row) {
    const links = Array.from(row.querySelectorAll(LESSON_LINK_SELECTOR));

    for (const link of links) {
      const href = link.getAttribute('href');
      if (!href) {
        continue;
      }

      const url = parseSameOriginUrl(href);
      if (!url || !lessonUnitPath.test(url.pathname)) {
        continue;
      }

      url.pathname = url.pathname.replace(/\/(?:theory_unit|quiz_unit|exercise_unit)\/?$/, '/theory_unit');
      return url.href;
    }

    return null;
  }

  function getMiddleClickLessonUrl(event) {
    if (event.button !== 1) {
      return null;
    }

    const target = asElement(event.target);
    if (!target || target.closest(INTERACTIVE_SELECTOR)) {
      return null;
    }

    const row = target.closest('tr');
    if (!row || row.closest('[aria-hidden="true"]')) {
      return null;
    }

    return getLessonUrlFromRow(row);
  }

  function openInBackgroundTab(url) {
    if (typeof GM_openInTab === 'function') {
      GM_openInTab(url, {
        active: false,
        insert: true,
        setParent: true,
      });
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function suppressNativeMiddleClick(event) {
    if (!getMiddleClickLessonUrl(event)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
  }

  document.addEventListener('mousedown', suppressNativeMiddleClick, true);
  document.addEventListener('mouseup', suppressNativeMiddleClick, true);

  document.addEventListener(
    'auxclick',
    (event) => {
      const url = getMiddleClickLessonUrl(event);
      if (!url) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      openInBackgroundTab(url);
    },
    true,
  );
})();
