---
title: "SPA и AI-поиск: что проверить"
sidebar:
  order: 8
description: Мой сайт на React в браузере выглядел нормально, а всем, кто не выполняет JavaScript, показывал «Loading...». Пять проверок для SPA, которые я теперь делаю, и команды для агента.
updated: 2026-12-20
sources:
  - curl, site smolevich.com, measured 2026-12-20
  - Readability 0.6.0, site smolevich.com, measured 2026-12-20
  - Playwright, site smolevich.com, measured 2026-12-20
  - PageSpeed Insights mobile, site smolevich.com, measured 2026-12-20
  - Lighthouse 13.9.1 mobile, site smolevich.com, measured 2026-12-20
  - AI-crawler не выполняют JavaScript, исследование Vercel и MERJ — https://vercel.com/blog/the-rise-of-the-ai-crawler
  - Порог progressiveChunkSize по умолчанию, 12800 байт, в React 19.2.3 — https://github.com/facebook/react/blob/v19.2.3/packages/react-server/src/ReactFizzServer.js#L420
  - renderToString передаёт для того же порога Infinity — https://github.com/facebook/react/blob/v19.2.3/packages/react-dom/src/server/ReactDOMLegacyServerImpl.js#L72
  - Функция prerender и её параметры — https://react.dev/reference/react-dom/static/prerender
  - hydrateRoot и что такое расхождение при гидрации — https://react.dev/reference/react-dom/client/hydrateRoot
  - Ошибка React 418, HTML сервера и браузера не совпал — https://react.dev/errors/418
  - Библиотека, которая извлекает текст для режима чтения Firefox — https://github.com/mozilla/readability
  - Граница хорошего LCP, 2,5 секунды — https://web.dev/articles/lcp
  - Граница Total Blocking Time, 200 мс — https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time
---

## Что решаем

Мой личный сайт smolevich.com — SPA на React, то есть страницу собирает в браузере JavaScript. Каждый адрес я заранее отрисовываю при сборке, так что текст должен лежать в HTML сразу, ещё до того, как браузер запустит хоть один скрипт. В браузере всё выглядело идеально.

20 декабря 2026 года внешний аудит скачал все 50 страниц из sitemap без JavaScript. На 29 из них была одна надпись: «Loading...». Роботы ChatGPT, Claude и Perplexity JavaScript не выполняют, это показало исследование Vercel и MERJ, так что для них все эти 29 страниц были попросту пустыми.

В тот же день я это починил, а заодно ещё три проблемы того же рода. Ниже — как выглядела каждая, как я её нашёл и какая проверка теперь её ловит.

## Шаги

### 1. Что получает робот без JavaScript

Скачайте страницу так, как это делает crawler, и поищите фразу, которую видите на экране:

```bash
curl -s https://smolevich.com/ru/ | grep -c 'фраза со страницы'
```

Потом прогоните тот же HTML через Readability. Это библиотека, на которой работает режим чтения в Firefox: она берёт страницу и возвращает только основной текст, а я использую её как замену роботу, который забирает с вашей страницы текст и выбрасывает всё остальное. На моих сломанных страницах она возвращала одно «Loading...».

Текст при этом в HTML был, так что grep по фразе его находит и ничего плохого не показывает. Лежал он в скрытом блоке — это следующий шаг.

### 2. Не спрятан ли текст за «Loading...»

Я перевёл сборку с `renderToString` на `prerender` из `react-dom/static`, React 19. Prerender — шаг сборки, который превращает каждый адрес в готовый HTML. Новая функция по умолчанию выносит крупные блоки отдельно.

Выносит она блоки Suspense — части страницы, которые React может показать позже, а до того рисует заглушку (fallback). Если блок больше `progressiveChunkSize`, по умолчанию 12 800 байт, prerender его вырезает и оставляет на его месте `<template id="B:0">` и fallback, у меня это и было «Loading...».

Само содержимое уходит в отдельный `<div hidden id="S:0">`, а на место его ставит маленький встроенный скрипт `$RC`. Без JavaScript подмены не происходит.

`renderToString` передаёт для этого порога `Infinity`, поэтому до перехода ничего не вырезалось. Русские страницы попадали под порог чаще, потому что кириллица в UTF-8 весит два байта на букву.

Лечится одним параметром:

```js
await prerender(tree, { progressiveChunkSize: Infinity });
```

И тестом по собранному `dist/`. Мои старые тесты сравнивали `textContent`, а он включает и скрытый текст. Новый падает, если внутри `#root` есть хоть один из трёх маркеров:

```bash
grep -rlE '<template id="B:|hidden id="S:|\$RC\(' dist --include=index.html
```

Блок выносится и меньше порога, если в нём есть таблицы стилей с `precedence` или картинки, которых React ждёт. Тот же grep ловит и это. После исправления маркеров не осталось ни на одной из 50 страниц, это мой замер вечером 20 декабря.

### 3. Не добавляет ли JavaScript второй title

Четыре страницы — оба списка статей блога, страница AI-бота и методика бенчмарка — не гидрировались. Гидрация — это когда React подключается к уже готовому HTML, а эти страницы вместо неё вызывали `createRoot`, который готовый HTML выбрасывает и рисует всю страницу заново.

Поэтому после JavaScript на каждой было по два `title`, два `description` и два `canonical`. У страницы бота два title ещё и различались. Робот, который JavaScript всё-таки выполняет, как Google, получает два ответа на один вопрос и выбирает между ними сам, как ему покажется правильным.

Исправление из двух частей. Я перевёл эти страницы на `hydrateRoot`, а сборка теперь кладёт в HTML начальные данные страницы. До этого страница бота брала рейтинг у API уже в браузере, а список статей собирался в `useEffect`, и в готовом HTML список был пустой.

После этого гидрация упала с ошибкой React #418 — HTML с сервера не совпал с тем, что нарисовал браузер. Различались две вещи.

Даты форматировались через `Intl` и выходили по-разному на машине сборки и в браузере, а адрес API при сборке был тестовый, в браузере же боевой. Теперь даты я форматирую в UTC руками, а адрес везде боевой.

После исправления Playwright насчитал по одному `title`, `description` и `canonical` на каждой из 50 страниц, ошибок в консоли не было.

### 4. Не грузится ли тяжёлый кусок до прокрутки

В статье про рынок GPU есть 3D-схема на three.js. Она была ленивой: `IntersectionObserver` с `rootMargin: '300px'` загружал её код, когда схема подходила к экрану.

На телефоне заглушка схемы стоит уже на первом экране, поэтому observer срабатывал в момент открытия страницы, и тяжёлый код грузился вообще без прокрутки. Аудит намерил Total Blocking Time — сколько времени браузер был занят и не реагировал на нажатия — от 140 до 310 мс в четырёх замерах. Граница у Lighthouse — 200 мс.

Теперь наблюдение начинается только после первого `scroll`, `wheel`, `touchmove` или `keydown`. Был вариант с кнопкой «Показать 3D-схему», но я от него отказался: это лишний клик для каждого читателя и новый текст сразу на двух языках.

### 5. Сдвинулся ли LCP

LCP, Largest Contentful Paint, — момент, когда появляется самый крупный элемент страницы. Хорошим Google считает LCP до 2,5 секунды.

| Страница | До, PageSpeed Insights | После, Lighthouse у меня |
|---|---|---|
| `/blog/` | 2,9 с | 0,92–0,99 с |
| `/smolevich-ai-bot/` | 2,7 с | 1,06 с |
| `/benchmark-methodology/` | 3,5 с | 0,91–0,92 с |

Колонки сняты разными способами, поэтому смотрите на направление, а во сколько раз — не считайте. «До» — по одному замеру PageSpeed Insights для телефона на страницу, из аудита.

Для «после» API PageSpeed отказал мне по дневной квоте, и я запустил Lighthouse 13.9.1 у себя, профиль телефона, по три замера на страницу. PageSpeed тоже работает на Lighthouse, только на серверах Google, и цифры у той же страницы там выходят другие.

На статье про GPU тот же Lighthouse дал Total Blocking Time 0 мс во всех трёх замерах.

## Что не сработало

- **grep по тексту**. Слова в HTML были, поэтому grep по фразе проходил. Лежали они внутри `hidden`, и проблему показали только Readability и три маркера.
- **Мои собственные тесты**. Они сверяли `textContent` готового корня со страницей. `textContent` читает и скрытые узлы, так что 29 сломанных страниц прошли все тесты.
- **Комментарий в моём же скрипте сборки**. Там было написано, что `prerender` дожидается ленивых страниц, и это правда. Но «Loading...» он всё равно оставляет для каждого блока больше порога, а комментарий создавал ощущение, что всё в порядке.
- **Гидрация страниц с данными как есть**. Одна замена `createRoot` на `hydrateRoot` давала ошибку #418: даты и адрес API у сборки и браузера различались.
- **Замерить «после» так же, как аудит мерил «до»**. API PageSpeed Insights ответил ошибкой дневной квоты на все двенадцать запусков, поэтому в таблице два разных метода.

## Проверить

- `curl -s <страница> | grep -cE '<template id="B:|hidden id="S:|\$RC\('` выдаёт 0 на каждой странице из sitemap.
- Readability по сырому HTML возвращает настоящий текст, а не «Loading...». У меня на самой короткой странице вышло 446 знаков.
- В браузере после JavaScript `document.querySelectorAll('title').length` равно 1, и так же для `meta[name="description"]` и `link[rel="canonical"]`.
- В консоли нет «Minified React error #418» и «Hydration failed».
- DevTools → Network в профиле телефона, без прокрутки: тяжёлого куска нет. На моей статье про GPU `GpuMarket-*.js` до прокрутки грузился 0 раз, после — один.
- PageSpeed Insights, телефон, три замера: LCP меньше 2,5 с, Total Blocking Time меньше 200 мс.

## Инструкция для агента

Отдайте это Claude Code, Codex или любому агенту с доступом к терминалу. Замените `https://example.com` на свой сайт. Скриптам нужен Node и `npm i playwright jsdom @mozilla/readability` в пустой папке.

**1. Все адреса из sitemap и маркеры без JavaScript.**

```bash
SITE=https://example.com
curl -s $SITE/sitemap.xml | grep -o '<loc>[^<]*</loc>' | sed 's/<[^>]*>//g' > urls.txt
while read -r u; do
  n=$(curl -s "$u" | grep -cE '<template id="B:|hidden id="S:|\$RC\(|Loading\.\.\.')
  echo "$n $u"
done < urls.txt | sort -rn | head
```

Строка, которая начинается не с 0, — страница, которую робот видит полупустой. Сюда попадёт и страница, где слово Loading стоит в тексте честно, так что откройте её и посмотрите.

**2. Что Readability извлекает без JavaScript.** Сохраните как `readability.mjs` и запустите `node readability.mjs urls.txt`.

```js
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

for (const url of readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  const html = await (await fetch(url)).text();
  const text = new Readability(new JSDOM(html, { url }).window.document).parse()?.textContent ?? '';
  console.log(text.trim().length, url, JSON.stringify(text.trim().slice(0, 60)));
}
```

Короткая длина или «Loading» в начале текста значат, что без JavaScript текста не достать.

**3. Теги в head и ошибки гидрации после JavaScript.** Сохраните как `after-js.mjs` и запустите `node after-js.mjs urls.txt`.

```js
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const url of readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle' });
  const tags = await page.evaluate(() => ['title', 'meta[name="description"]', 'link[rel="canonical"]']
    .map((s) => document.querySelectorAll(s).length).join('/'));
  console.log(tags, errors.some((e) => /#418|Hydration/i.test(e)) ? 'HYDRATION' : 'ok', url);
  await page.close();
}
await browser.close();
```

Всё, что не `1/1/1 ok`, надо смотреть руками.

**4. Тяжёлый кусок до первой прокрутки.** Сохраните как `lazy.mjs` и подставьте шаблон имени файла из своей сборки.

```js
import { chromium } from 'playwright';

const [url, pattern] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 823 }, isMobile: true });
let hits = 0;
page.on('request', (r) => { if (new RegExp(pattern).test(r.url())) hits++; });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
console.log('before scroll:', hits);
await page.mouse.wheel(0, 600);
await page.waitForTimeout(4000);
console.log('after scroll:', hits);
await browser.close();
```

Запуск: `node lazy.mjs https://example.com/article/ 'Scene-.*\.js'`. До прокрутки должно быть 0.

**5. В репозитории, после сборки.** Если сайт отрисовывается заранее через React, добавьте grep из шага 2 раздела «Шаги» тестом по `dist/` и валите сборку на любом совпадении.

Рядом: доступ для crawler — в [AI-crawler и llms.txt](/ru/geo/llms-txt-and-crawlers/), а второй граф JSON-LD после JavaScript на том же сайте — в [Один человек, много сайтов](/ru/geo/one-person-many-sites/).
