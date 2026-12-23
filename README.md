# Tampermonkey scripts

Personal browser userscripts.

## MakerWorld — английское название модели

[Установить в Tampermonkey](https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/makerworld-english-title.user.js) и обновить [страницу модели](https://makerworld.com/ru/models/1354620-mtb-mud-guard-mudguard-seat-fender#profileId-1397964).

Под русским названием появляется строка **EN**. Текст можно выделять, а кнопка «Копировать» копирует название целиком. Подчёркнутые слова из тегов модели, например **mud guard**, открывают поиск MakerWorld в новой вкладке.

Скрипт сразу показывает слова из адреса и пробует уточнить название на английской странице той же модели без отправки cookies. Если она недоступна, остаётся вариант из адреса. Источник можно узнать, наведя курсор на **EN**. Совпадающие названия не дублируются.

## Hexlet My: middle-click lesson rows

Opens lesson rows in Hexlet `/my` progress modals in a new background tab with the middle mouse button.

Install/update URL:

https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/hexlet-middle-click-lessons.user.js

For future updates, edit `hexlet-middle-click-lessons.user.js`, bump `@version`, commit, and push to `main`. Tampermonkey will check `@updateURL` automatically.

## Grafana Overview — CVE SSH

[Установить скрипт](https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/grafana-cve-ssh.user.js) в Tampermonkey и обновить страницу Overview.

Клик по «обновить», «ребут» или «обновить+ребут» в колонке CVE action копирует команду SSH для root. Адрес берётся из колонки IP той же строки. Требуется IPv4. Скрипт ничего не запускает и не отправляет данные таблицы в сеть. Перед запуском проверьте адрес и команду. Обновление затронет все доступные для apt upgrade пакеты.

Для выпуска обновления увеличьте @version и отправьте файл в main.
