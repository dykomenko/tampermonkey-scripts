// ==UserScript==
// @name         Wildberries — статусы доставки
// @namespace    https://github.com/dykomenko/tampermonkey-scripts
// @version      1.0.0
// @description  Этап и время доставки, срок хранения и прогноз WB на карточках заказов
// @match        https://www.wildberries.ru/*
// @match        https://www.wildberries.by/*
// @match        https://wildberries.ru/*
// @match        https://wildberries.by/*
// @run-at       document-start
// @sandbox      raw
// @grant        none
// @noframes
// @updateURL    https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/wb-delivery.user.js
// @downloadURL  https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/wb-delivery.user.js
// ==/UserScript==

(() => {
  'use strict';
  const onPage = () => /^\/lk\/myorders\/delivery\/?$/.test(location.pathname);
  const cardSelector = '[data-testid="deliveryBlockItem"][data-test-rid]';
  const nativeSelector = '[data-testid="groupedStatusText"]';
  const trackerHosts = new Set(['status-tracker.wb.ru', 'wbx-status-tracker.wildberries.ru']);
  const events = new Map(),
    orders = new Map(),
    cached = new Map(),
    details = new Map();
  const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
  const stamp = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  let db,
    readKey = '',
    timer,
    failed = false,
    previousPage = false;
  const clean = (value) =>
    typeof value === 'string'
      ? value
          .trim()
          .replace(/\+?\d[\d ()-]{8,}\d/g, '…')
          .slice(0, 120)
      : '';
  const list = (value) => (Array.isArray(value) ? value : []);
  function time(value) {
    let ms = Number(value);
    if (!Number.isFinite(ms) && typeof value === 'string') ms = Date.parse(value);
    if (ms > 1e17) ms /= 1e6; // WB tracker uses nanoseconds.
    if (ms < 1e11) ms *= 1000;
    return ms > 1.5e12 && ms < 4.1e12 ? Math.trunc(ms) : 0;
  }
  function schedule() {
    if (window.document && !timer && (onPage() || previousPage)) timer = setTimeout(render, 80);
  }
  function track(payload) {
    const found = new Set();
    for (const group of list(payload)) {
      const rows = Array.isArray(group) ? group : [group];
      const rid = rows[0]?.rid;
      if (!rid) continue;
      for (const row of rows) {
        if (!row || (row.rid && row.rid !== rid)) continue;
        const at = time(row.date);
        const name = clean(row.status_name);
        if (!at || !name) continue;
        found.add(rid);
        if ((events.get(rid)?.at || 0) <= at) events.set(rid, { at, name, code: String(row.status_id) });
      }
    }
    return found;
  }
  function orderInfo(item, delivery) {
    return {
      parent: item.parent_rid || item.parentRid,
      method: Number(delivery?.delivery_type || item.delivery_type || item.smId),
      end: time(item.expiry_dt || item.expirationTimestamp),
      eta:
        time(item.estimated_delivery_time || item.estimatedDeliveryDate) ||
        time(delivery?.delivery_time || delivery?.time_from || item.delivery_time || item.dateTime),
    };
  }
  function parseOrders(body) {
    const data = body?.data ?? body?.value ?? body;
    for (const order of list(data)) {
      for (const item of list(order?.rids)) {
        if (!item?.uid) continue;
        const delivery = item.delivery_id && list(order.deliveries).find((d) => d.id === item.delivery_id);
        orders.set(item.uid, orderInfo(item, delivery));
      }
    }
    for (const item of list(data?.positions)) {
      if (item?.rId) orders.set(item.rId, orderInfo(item));
    }
  }

  // Keep WB's request, promise and response intact. Read a copy only for these APIs.
  function source(input) {
    const raw = typeof input === 'string' ? input : input?.url || input?.href;
    if (!raw || !/\/(statuses|last-status|orders|delivery\/active)(?:[/?#]|$)/.test(raw)) return;
    const u = new URL(raw, location.href);
    if (u.protocol !== 'https:') return;
    if (
      trackerHosts.has(u.hostname) &&
      /^\/api\/v[56]\/(?:statuses(?:\/[^/]+)?|last-status)\/?$/.test(u.pathname)
    )
      return track;
    if (
      /(^|\.)(wildberries\.(ru|by)|wb\.ru)$/.test(u.hostname) &&
      /^\/(?:api\/v2\/orders|webapi\/v2\/lk\/myorders\/delivery\/active)\/?$/.test(u.pathname)
    )
      return parseOrders;
  }
  const fetchWB = window.fetch;
  window.fetch = function (...args) {
    const result = Reflect.apply(fetchWB, this, args);
    try {
      const parse = source(args[0]);
      if (parse) {
        // History can be paginated. Don't invalidate other pages on a partial failure.
        let requested = [];
        if (parse === track && typeof args[1]?.body === 'string') {
          try {
            requested = list(JSON.parse(args[1].body)?.ids);
          } catch {
            /* unknown format */
          }
        }
        result
          .then((response) => {
            if (!response.ok) throw Error();
            return response.clone().json();
          })
          .then(parse)
          .catch(() => null)
          .then((found) => {
            if (parse !== track) return;
            failed = !found?.size;
            if (!requested.length && failed) {
              events.clear();
              details.clear();
            }
            for (const id of requested) {
              if (!found?.has(id)) {
                events.delete(id);
                details.delete(id);
              }
            }
          })
          .finally(() => {
            readKey = '';
            schedule();
          });
      }
    } catch {
      /* A nonstandard fetch input must not affect the page. */
    }
    return result;
  };

  // Reuse only the orders connection opened by this WB page. Never open a
  // different account's database or create/upgrade an object store.
  try {
    const idb = window.indexedDB,
      open = idb.open;
    idb.open = function (...args) {
      const req = Reflect.apply(open, this, args);
      if (typeof args[0] === 'string' && args[0].startsWith('orders_')) {
        req.addEventListener(
          'success',
          () => {
            if (db && db.name !== req.result.name) {
              events.clear();
              orders.clear();
              cached.clear();
              details.clear();
              failed = false;
            }
            db = req.result;
            readKey = '';
            schedule();
          },
          { once: true },
        );
      }
      return req;
    };
  } catch {
    /* Storage is optional. */
  }

  function readOrders(ids) {
    const key = JSON.stringify([...ids]);
    if (!db || !ids.size || readKey === key) return;
    readKey = key;
    try {
      const current = db;
      const store = db.transaction('orders', 'readonly').objectStore('orders');
      const request = store.openCursor(IDBKeyRange.bound('/orders/', '/orders/\uffff'));
      const next = new Map();
      request.onsuccess = () => {
        if (current !== db || key !== readKey || !onPage()) return;
        const cursor = request.result;
        if (!cursor) {
          cached.clear();
          next.forEach((value, id) => cached.set(id, value));
          schedule();
          return;
        }
        if (!String(cursor.key).startsWith('/orders/archive')) {
          for (const order of list(cursor.value?.file)) {
            for (const state of list(order?.rid_states)) {
              if (
                !ids.has(state?.rid) ||
                state.archive ||
                state.is_canceling ||
                [2, 5].includes(+state.state)
              )
                continue;
              const item = list(order.items).find((i) => list(i?.rids).includes(state.rid));
              const position = list(item?.positions).find((p) => p?.rid === state.rid);
              const at = time(state.updated_dt);
              if ((next.get(state.rid)?.at || 0) > at) continue;
              next.set(state.rid, {
                name: clean(state.tracking),
                code: String(state.tracking_id),
                at,
                parent: item?.parentRid,
                end: time(state.expiration_timestamp),
                method: Number(position?.delivery_type || order.delivery?.delivery_type),
                eta:
                  time(item?.estimated_delivery_time) ||
                  time(
                    position?.delivery_time ||
                      order.delivery?.delivery_time ||
                      item?.expected_delivery_time ||
                      state.delivery_date,
                  ),
              });
            }
          }
        }
        cursor.continue();
      };
    } catch {
      /* WB may have closed its database. */
    }
  }

  // WB's own dialog may contain a more specific date. Only accept an unambiguous
  // match. Swiper's active slide can be the first visible item, not the selected one.
  function rememberDialog(cards) {
    const timeline = document.querySelector('[data-testid="trackingStatusList"]');
    const dialog = timeline?.closest('[role="dialog"],dialog');
    if (!dialog) return;
    const selected = dialog.querySelectorAll('.swiper-slide[class*=" active--"] img');
    const sku = (img) => img?.src?.match(/\/(\d+)\/images\//)?.[1];
    const value = selected.length === 1 && sku(selected[0]);
    if (!value) return;
    const matches = cards.filter((el) => sku(el.querySelector('img')) === value);
    if (matches.length !== 1) return;
    const id = matches[0].getAttribute('data-test-rid');
    const row = timeline.querySelector('[data-testid="trackingStatusItem"]');
    const text = (sel) => clean(timeline.querySelector(sel)?.textContent);
    const name = clean(row?.querySelector('b')?.textContent);
    const when = clean(row?.querySelector('span')?.textContent);
    const storage = clean(row?.querySelector('[class*="item-storage"]')?.textContent);
    const eta = text('[data-test-id="status-tracker-awaiting-date-value"]');
    if (name || eta) details.set(id, { name, when, storage, eta });
  }
  const style = `
    .wbd-info{display:flex;flex-direction:column;align-items:flex-start;gap:3px;
      margin:7px 0 2px;padding:7px 9px;border-radius:10px;box-sizing:border-box;
      background:#f3f1fc;color:#4b3487;font:500 12px/1.35 system-ui,sans-serif;
      white-space:normal;overflow-wrap:anywhere;max-width:100%;text-align:left}
    .wbd-info b{font:650 13px/1.3 system-ui,sans-serif;color:inherit}
    .wbd-info[data-kind="ready"]{background:#e2f6ec;color:#006344}
    .wbd-info[data-kind="old"]{background:#fff3dd;color:#7a4800}
    .wbd-info small{font:inherit;font-size:11px;opacity:.88}
    .wbd-info a{color:inherit;text-decoration:underline;font:inherit}
  `;
  function describe(id, native) {
    const saved = cached.get(id),
      info = orders.get(id),
      detail = details.get(id);
    const parent = info?.parent || saved?.parent;
    const live = events.get(id) || events.get(parent);
    const method = info?.method || saved?.method;
    const pickup = [6, 99].includes(method);
    const end = info?.end || saved?.end,
      eta = info?.eta || saved?.eta;
    const nativeReady = /^(жд[её]т вас|можно забирать|готов к выдаче|приходите за товаром)$/i.test(native);
    const old = !live && !detail?.name && !nativeReady && !!saved?.name;
    const status = live || (detail?.name ? detail : null) || (old ? saved : null);
    // Code 210 can also be an intermediate courier event.
    const ready = live ? live.code === '210' && (pickup || (!method && nativeReady)) : nativeReady;
    const expired = (pickup || nativeReady) && end && new Date(end).setHours(23, 59, 59, 999) < Date.now();
    const showEta = !ready && !['210', '230', '240', '241', '250'].includes(status?.code);
    const lines = [];
    let kind = '';
    if (ready && !expired) {
      kind = 'ready';
      lines.push(['b', 'Можно забирать']);
    } else if (status && (!nativeReady || live)) {
      if (old || expired) kind = 'old';
      const title =
        status.code === '210' && !pickup && !nativeReady
          ? 'В пункте выдачи · уточните способ получения'
          : status.name;
      if (!expired || status.code !== '210') lines.push(['b', old ? 'Кэш WB · ' + title : title]);
    } else if (!nativeReady && (!native || /^(подробнее|будет позже)$/i.test(native))) {
      kind = 'old';
      lines.push(['b', failed ? 'Трекер недоступен' : 'Нет данных о прибытии']);
    }
    if (status?.when) lines.push(['small', status.when]);
    else if (status?.at) {
      lines.push(['small', (old ? 'Кэш от ' : '') + stamp.format(status.at)]);
    }
    if (ready && !expired && detail?.storage) {
      lines.push(['span', detail.storage]);
    } else if (end && (pickup || nativeReady) && (ready || !live || expired)) {
      const label = expired ? 'Срок истёк ' : 'Хранение до ';
      lines.push(['span', (!info?.end ? 'Кэш · ' : '') + label + day.format(end)]);
      if (expired) kind = 'old';
    } else if (showEta && detail?.eta) {
      lines.push(['span', 'Прогноз · ' + detail.eta]);
    } else if (showEta && eta) {
      const late = new Date(eta).setHours(23, 59, 59, 999) < Date.now();
      lines.push([
        'span',
        (!info?.eta ? 'Кэш · ' : '') + (late ? 'Ожидалось ' : 'Прогноз · ') + day.format(eta),
      ]);
    }
    if (!live && (old || kind === 'old')) {
      if (old) lines.push(['small', 'Проверьте актуальность в WB']);
      if (location.hostname.endsWith('.ru')) lines.push(['a', 'Сверить на WB.by']);
    }
    return { kind, lines };
  }
  function paint(card, model) {
    let box = card.querySelector('.wbd-info');
    if (!model.lines.length) {
      box?.remove();
      return;
    }
    const key = JSON.stringify(model);
    if (box?.dataset.view === key) return;
    if (!box) {
      box = document.createElement('div');
      box.className = 'wbd-info';
      box.addEventListener('click', (e) => e.stopPropagation());
      card.append(box);
    }
    box.dataset.view = key;
    box.dataset.kind = model.kind;
    box.replaceChildren(
      ...model.lines.map(([tag, text]) => {
        const el = document.createElement(tag);
        el.textContent = text.replace(/(\d) (?=[а-яё]{3,})/gi, '$1\u00a0');
        if (tag === 'a') {
          el.href = 'https://www.wildberries.by/lk/myorders/delivery';
          el.target = '_blank';
          el.rel = 'noopener noreferrer';
        }
        return el;
      }),
    );
  }
  function render() {
    timer = null;
    previousPage = onPage();
    if (!previousPage) {
      document.querySelectorAll('.wbd-info,#wbd-style').forEach((el) => el.remove());
      cached.clear();
      details.clear();
      readKey = '';
      return;
    }
    if (!document.head) return;
    if (!document.getElementById('wbd-style')) {
      const sheet = document.createElement('style');
      sheet.id = 'wbd-style';
      sheet.textContent = style;
      document.head.append(sheet);
    }
    const ids = new Set();
    const cards = [...document.querySelectorAll(cardSelector)];
    rememberDialog(cards);
    for (const card of cards) {
      const id = card.getAttribute('data-test-rid');
      const label = card.querySelector(nativeSelector);
      if (!id || (!label && !card.querySelector('[aria-label="Меню доставки товара"]'))) {
        card.querySelector('.wbd-info')?.remove();
        continue;
      }
      ids.add(id);
      paint(card, describe(id, label?.textContent.trim() || ''));
    }
    readOrders(ids);
  }
  new MutationObserver(schedule).observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['data-test-rid'],
  });
  window.addEventListener('pageshow', schedule);
  window.addEventListener('popstate', schedule);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      readKey = '';
      schedule();
    }
  });
  schedule();
})();
