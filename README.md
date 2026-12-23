# Tampermonkey scripts

Personal browser userscripts.

## Wildberries — статусы доставки

[Установить в Tampermonkey](https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/wb-delivery.user.js) и обновить страницу заказов на [WB.ru](https://www.wildberries.ru/lk/myorders/delivery) или [WB.by](https://www.wildberries.by/lk/myorders/delivery).

Под карточкой появятся последний этап доставки и время события. Если WB передал даты, скрипт добавит прогноз прибытия или срок хранения. Иногда дата появляется после открытия штатного окна «Статус доставки». Зелёная отметка означает, что WB сообщил о готовности к выдаче. Оплата и прибытие в сортировочный центр для этого недостаточны.

При сбое трекера скрипт ищет данные по идентификатору позиции в локальном кэше заказов WB. Данные с пометкой «Кэш» могут устареть. Если подтверждения нет, перед поездкой проверьте статус в приложении или на втором домене WB. Для него может понадобиться отдельный вход. Скрипт не снимает сетевые блокировки.

Скрипт загружается на обоих сайтах с начала открытия страницы, чтобы видеть штатные ответы WB и при переходах без перезагрузки. Интерфейс добавляется только в разделе доставок. Скрипт не создаёт собственных сетевых запросов, не меняет заказы и не записывает данные на диск. Обновления устанавливает Tampermonkey через GitHub.

## Hexlet My: middle-click lesson rows

Opens lesson rows in Hexlet `/my` progress modals in a new background tab with the middle mouse button.

Install/update URL:

https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/hexlet-middle-click-lessons.user.js

For future updates, edit `hexlet-middle-click-lessons.user.js`, bump `@version`, commit, and push to `main`. Tampermonkey will check `@updateURL` automatically.

## Grafana Overview — CVE SSH

[Установить скрипт](https://raw.githubusercontent.com/dykomenko/tampermonkey-scripts/main/grafana-cve-ssh.user.js) в Tampermonkey и обновить страницу Overview.

Клик по «обновить», «ребут» или «обновить+ребут» в колонке CVE action копирует команду SSH для root. Адрес берётся из колонки IP той же строки. Требуется IPv4. Скрипт ничего не запускает и не отправляет данные таблицы в сеть. Перед запуском проверьте адрес и команду. Обновление затронет все доступные для apt upgrade пакеты.

Для выпуска обновления увеличьте @version и отправьте файл в main.
