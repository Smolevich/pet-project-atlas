---
title: Настоящий краулер или подделка
sidebar:
  order: 4
description: Имя бота в User-Agent ничего не доказывает. Как Cloudflare подтверждает краулер, что видно на бесплатном тарифе, запрос GraphQL, который отделяет настоящих от подделок, и одно правило WAF — с цифрами за тридцать дней по моей зоне.
updated: 2026-12-20
sources:
  - Cloudflare GraphQL Analytics, site voice.smolevich.com, measured 2026-10-18
  - Cloudflare GraphQL Analytics, site smolevich.com, measured 2026-10-17
  - Как Cloudflare подтверждает бота — https://developers.cloudflare.com/bots/concepts/bot/verified-bots/
  - Обратный DNS и опубликованные списки IP — https://developers.cloudflare.com/bots/reference/bot-verification/ip-validation/
  - Какие категории получает подтверждённый бот, теперь legacy — https://developers.cloudflare.com/bots/concepts/bot/verified-bots/#legacy-categories
  - Поле правил cf.client.bot — https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/cf.client.bot/
  - Поле правил cf.verified_bot_category — https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/cf.verified_bot_category/
  - Операторы правил и на каких тарифах regex — https://developers.cloudflare.com/ruleset-engine/rules-language/operators/
  - Функция lower() в правилах — https://developers.cloudflare.com/ruleset-engine/rules-language/functions/
  - Custom rules и лимиты бесплатного тарифа — https://developers.cloudflare.com/waf/custom-rules/
  - Правило с not cf.client.bot — https://developers.cloudflare.com/waf/custom-rules/use-cases/allow-traffic-from-verified-bots/
  - Bot score и группы ботов по тарифам — https://developers.cloudflare.com/bots/concepts/bot-score/
  - Что есть против ботов на бесплатном тарифе — https://developers.cloudflare.com/bots/plans/free/
  - Сколько хранит Security Analytics на каждом тарифе — https://developers.cloudflare.com/waf/analytics/security-analytics/
  - Адрес GraphQL Analytics — https://developers.cloudflare.com/analytics/graphql-api/
  - Насколько глубоко хранятся adaptive-данные — https://developers.cloudflare.com/analytics/graphql-api/limits/
  - Почему Perplexity больше не подтверждённый бот — https://blog.cloudflare.com/perplexity-is-using-stealth-undeclared-crawlers-to-evade-website-no-crawl-directives/
  - Cloudflare GraphQL firewall events, site smolevich.com, measured 2026-10-24
  - Опубликованные исходящие адреса Anthropic — https://platform.claude.com/docs/en/api/ip-addresses
  - Список краулеров Anthropic bots.json, собран 2026-12-19, проверен 2026-12-20 — https://claude.com/crawling/bots.json
  - Статья Anthropic, которая ведёт на этот список, обновлена 2026-11-04 — https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
  - Страница Perplexity о краулерах и правило Cloudflare, которое она советует, проверено 2026-12-20 — https://docs.perplexity.ai/docs/resources/perplexity-crawlers
  - Опубликованные адреса PerplexityBot, собраны 2026-11-18, проверены 2026-12-20 — https://www.perplexity.ai/perplexitybot.json
  - Опубликованные адреса Perplexity-User, проверены 2026-12-20 — https://www.perplexity.ai/perplexity-user.json
  - Кто анонсирует части 160.79.104.0/21, RIPEstat — https://stat.ripe.net/resource/160.79.104.0/21
  - Чей блок 160.79.104.0/21, ARIN — https://search.arin.net/rdap/?query=160.79.104.0
---

## Что решаем

В User-Agent запроса написано `GPTBot`. User-Agent — это свободный заголовок, в котором клиент сам себя называет, и вписать туда можно что угодно. Мой [лог nginx](/ru/geo/who-actually-crawls-you/) не отличал настоящий краулер от сканера под его именем, и я считал их вместе.

Поэтому я снял тридцать дней из Cloudflare, который стоит перед всеми сайтами моего домена. По зоне целиком неподтверждённых имён краулеров оказалось почти в пять раз больше, чем подтверждённых. На одном сайте, voice.smolevich.com, картина вышла обратная.

## Шаги

### 1. Почему имени в заголовке нельзя верить

User-Agent — это то, что клиент решил отправить, так что `curl -A "GPTBot/1.1" https://example.com/` кладёт в ваш лог ровно ту же строку, что и настоящий краулер, и по самой строке их не различить.

За 30 дней, с 17 сентября по 16 октября 2026, моя зона приняла 245 883 запроса. 8 249 из них пришли под именами GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot или ChatGPT-User без подтверждения Cloudflare. Подтверждённых под этими пятью именами было 1 689.

Что это за запросы, видно по тому, куда они шли. Запросов с `.env` в пути — это файл, где приложения держат пароли и ключи, — по зоне набралось 19 398. Из 1 996 неподтверждённых запросов PerplexityBot только 60 попали на страницы, которые у меня есть.

### 2. Как Cloudflare решает, что бот настоящий

У Cloudflare есть список verified bots — подтверждённых ботов. Владелец бота регистрирует шаблон User-Agent и способ доказать, откуда идут его запросы.

Способов три: опубликованный список диапазонов IP, который Cloudflare забирает сам, обратный DNS — IP резолвится обратно в домен, названный владельцем, например `googlebot.com`, — или криптографическая подпись на каждом запросе, она называется Web Bot Auth.

Запрос, прошедший проверку, получает категорию: `Search Engine Crawler`, `AI Crawler`, `AI Assistant`, `AI Search` и ещё с десяток.

С 1 июля 2026 Cloudflare раскладывает ботов по новой схеме — Search, Agent, Training и ещё Direct или Intermediary, то есть кто управляет ботом, — а эти имена называет legacy categories, проверено 2026-11-14. В фильтре **Traffic** и в правилах WAF старые имена работают, так что всё ниже в силе.

Запрос, который проверку не прошёл или пришёл от незарегистрированного бота, получает пустую категорию, и это пустое поле — весь мой тест.

Один бот не проходит его нарочно: в августе 2025 Cloudflare убрал Perplexity из подтверждённых ботов, после того как поймал его на обходе сайтов под необъявленными именами. Так что любой запрос PerplexityBot неподтверждённый, настоящий тоже.

### 3. Что видно на бесплатном тарифе, а что нет

На бесплатном тарифе есть категория подтверждённого бота, и ничего тоньше.

| Что | Free | Платно |
|---|---|---|
| Категория подтверждённого бота — в правилах, GraphQL и дашборде | да | да |
| `cf.client.bot`, true для подтверждённого бота | да | да |
| Группы вроде «likely automated» | нет | от Pro |
| Bot score, оценка 1–99 на каждый запрос | нет | Enterprise Bot Management |
| Regex в правилах | нет | от Business |
| ASN как поле GraphQL | нет | не проверял |

ASN — номер сети, которой принадлежит IP, например облачного провайдера, — стоил мне вечера. GraphQL моей зоны ответил `does not have access to the field 'clientasn'`. В дашборде ASN всё равно печатается у каждого запроса из выборки, по одной строке.

На бесплатном тарифе есть и Bot Fight Mode, который показывает челлендж простым ботам с облачных хостингов и headless-браузерам, но не говорит, кого поймал.

### 4. Разделить в дашборде

1. Откройте зону, затем **Security** → **Analytics**, вкладка **Traffic**.
2. Нажмите **Filter** и наберите `bot`. На моей бесплатной зоне из ботовых полей было только **Verified Bot Category**.
3. Выберите категорию, например `AI Crawler`, и смотрите график: это подтверждённый трафик.
4. Пролистайте до **Sampled logs** и раскройте строку. У подтверждённого запроса рядом с IP, страной, ASN и User-Agent стоит **Verified Bot Category: AI Crawler**. У подделки имя бота есть в User-Agent, а строки с категорией нет.

Фильтра по User-Agent в бесплатном дашборде нет, так что спросить его «всё, что называет себя GPTBot и не подтверждено» нельзя — для этого нужен GraphQL.

### 5. Разделить через GraphQL

GraphQL Analytics — API запросов Cloudflare по адресу `https://api.cloudflare.com/client/v4/graphql`. Нужен API-токен с правом **Zone → Analytics → Read**.

Один день на запрос держит вас ниже лимита строк. Adaptive-данные — выборочный датасет по запросам, который читает этот запрос, — хранятся не меньше 31 дня на любом тарифе, поэтому тридцать дней — самое длинное окно, которое я смог взять.

```bash
curl -s https://api.cloudflare.com/client/v4/graphql \
  -H "Authorization: Bearer $CF_API_TOKEN" -H "Content-Type: application/json" \
  --data @- <<'EOF'
{"query": "{ viewer { zones(filter:{zoneTag:\"YOUR_ZONE_ID\"}) { rows: httpRequestsAdaptiveGroups(limit:10000, filter:{datetime_geq:\"2026-10-17T00:00:00Z\", datetime_lt:\"2026-10-18T00:00:00Z\", clientRequestHTTPHost:\"example.com\"}, orderBy:[count_DESC]) { count dimensions { userAgent verifiedBotCategory clientRequestPath clientCountryName edgeResponseStatus } } } } }"}
EOF
```

Дальше каждую строку разбирайте по двум вопросам: есть ли в `userAgent` имя бота и пустая ли строка в `verifiedBotCategory`. Имя есть, а категория пустая — такой запрос я называю неподтверждённым.

```bash
jq -r '.data.viewer.zones[0].rows[]
  | select(.dimensions.userAgent | test("gptbot|claudebot|perplexitybot|oai-searchbot|chatgpt-user|googlebot|bingbot"; "i"))
  | [(if .dimensions.verifiedBotCategory == "" then "unconfirmed" else "verified" end), .count, .dimensions.clientRequestPath]
  | @tsv' day.json | sort | head -40
```

`count` здесь оценка. Adaptive-группы выборочные, и итог по моей зоне вышел на 1.6% выше собственного суточного счётчика Cloudflare.

### 6. Одно правило, которое режет подделки

WAF custom rule — фильтр, который Cloudflare прогоняет на каждом запросе до вашего сервера, — состоит из выражения и действия. На бесплатном тарифе таких правил пять.

Откройте **Security** → **Security rules**, создайте custom rule, переключитесь на **Edit expression** и вставьте:

```txt
(lower(http.user_agent) contains "gptbot"
 or lower(http.user_agent) contains "claudebot"
 or lower(http.user_agent) contains "oai-searchbot"
 or lower(http.user_agent) contains "chatgpt-user"
 or lower(http.user_agent) contains "googlebot"
 or lower(http.user_agent) contains "bingbot"
 or lower(http.user_agent) contains "perplexitybot")
and not cf.client.bot
and not (lower(http.user_agent) contains "perplexitybot"
         and ip.src in {107.20.236.150 18.210.92.235 18.97.1.228 18.97.9.100 18.97.9.101 18.97.9.102 18.97.9.103 18.97.9.96 18.97.9.97 18.97.9.98 18.97.9.99 3.222.232.239 3.224.62.45 3.41.218.160 3.41.218.161 3.41.218.162 3.41.218.163 3.41.218.164 3.41.218.165 3.41.218.166 3.41.218.167})
```

Действие — **Block**. `lower()` и `contains` заменяют regex, которого на бесплатном тарифе нет, а `not cf.client.bot` значит «Cloudflare этот запрос не подтвердил». Та же проверка через поле категории — `cf.verified_bot_category eq ""`.

PerplexityBot требует последнего условия. Под этим именем Cloudflare не подтверждает ничего, и одного `not cf.client.bot` хватило бы, чтобы заблокировать настоящий краулер вместе с подделками. На моём voice-сайте это 141 запрос, и выглядели они настоящими.

Документация самой Perplexity, проверена 2026-12-20, не советует бота пропускать мимо правила. Она публикует адреса краулера в `perplexitybot.json` и просит сверять User-Agent с этим списком. В файле, который я скачал, 21 адрес, собран он 2026-11-18. Это и есть условие выше: PerplexityBot с этих адресов проходит, то же имя с любых других блокируется.

Адреса вставлены в правило списком, поэтому при любом изменении файла они устаревают. Перед копированием сверьте поле `creationTime`.

У `Perplexity-User` — агента, который открывает страницу, когда человек задаёт вопрос в Perplexity, — свой файл, `perplexity-user.json`. В его имени нет `perplexitybot`, так что это правило его не касается. Ещё Perplexity предупреждает, что правилом WAF Bot Fight Mode не обойти: если он включён, настоящий краулер всё равно может получить challenge.

### 7. Цифры по voice.smolevich.com

Свежая выгрузка, с 18 сентября по 17 октября 2026, только хост `voice.smolevich.com`: 45 219 запросов.

| Имя бота в User-Agent | Подтверждён | Без подтверждения |
|---|---|---|
| Googlebot | 673 | 7 |
| Bingbot | 568 | 0 |
| ChatGPT-User | 498 | 0 |
| OAI-SearchBot | 283 | 0 |
| ClaudeBot | 121 | 1 |
| GPTBot | 106 | 0 |
| PerplexityBot | 0 | 141 |
| Итого | 2 249 | 149 |

Куда шли эти 149:

| Куда | Запросов |
|---|---|
| Настоящие страницы из sitemap | 83 |
| `/robots.txt` | 45 |
| Картинки и аудиопримеры с этих страниц | 13 |
| Собственный скрипт Cloudflare для защиты почты | 8 |
| `/.env`, `wp-*` и прочие зонды | 0 |

148 из 149 пришли из США и один из Сербии. Тот один запросил главную как Googlebot, а в Сербии работаю я сам, так что считаю его, скорее всего, своим.

Сканеры на этом сайте именем бота не прикрываются. На пути с `.env` пришло 39 запросов и на `wp-*` ещё 3, и ни один не назвался ботом. У всех запросов к `.env` была обычная строка браузера.

В общем, на этом сайте правило выше заблокировало бы 8 запросов за месяц. Шесть из них — запрос скрипта Cloudflare под именем Googlebot, и это вполне может быть собственный рендерер Google. По всей зоне то же правило бьёт по тысячам.

### 8. Случай: настоящий Claude тоже попал под правило

Правило — как охранник на входе. Кто говорит «я бот», того охранник сверяет со своим списком настоящих ботов. Claude, когда открывает страницу по просьбе человека в чате claude.ai, в этом списке не значился, и охранник не пустил и его. Мы дописали охраннику одну строку: Claude с адресов самой Anthropic пропускать.

```mermaid
flowchart TD
  A["Пришёл запрос"] --> B{"1. Назвался ИИ-ботом?"}
  B -- нет --> P1["Проходи: обычный посетитель"]
  B -- да --> C{"2. Cloudflare знает его как настоящего бота?"}
  C -- да --> P2["Проходи: он в списке проверенных"]
  C -- нет --> D{"3. Это Claude-User с адреса Anthropic?"}
  D -- да --> P3["Проходи: настоящий Claude из claude.ai"]
  D -- нет --> S["Стоп: Managed Challenge, бот её не пройдёт"]
```

Правило зоны smolevich.com отправляет запрос на Managed Challenge, если в User-Agent имя ИИ-бота и выполняется `not cf.client.bot`. Claude-User — это агент, которым claude.ai открывает страницу по просьбе пользователя. Он приходит с 160.79.106.x, и проверенным ботом Cloudflare его не считает. 22 и 23 октября 2026 правило зачелленджило его 10 раз.

Исправили 23 октября. Одно условие:

```txt
and not (http.user_agent contains "Claude-User"
         and ip.src in {160.79.104.0/21})
```

`160.79.104.0/21` — один из двух диапазонов, которые Anthropic публикует как свои исходящие адреса, а ARIN записывает блок на Anthropic, PBC. Второй, `153.61.208.0/20`, назван на той же странице (проверено 2026-12-20). Там сказано, что каждый диапазон несёт разный трафик и что список неполный, поэтому исключение я оставил на том диапазоне, где сам видел Claude-User.

Список краулеров Anthropic `bots.json`, на который ведёт её статья поддержки, тут не помогает. В копии от 2026-12-19 лежат 216.73.216.0/22, 153.61.208.192/27 и 13 отдельных адресов, а 160.79.x там нет. Файл пересобрали за день до моей проверки, так что перед копированием читайте его `creationTime`.

Почему подсеть, а не ASN. По RIPEstat этот /21 анонсируют три сети: 160.79.106.0/24 — AS396982 (Google Cloud), 160.79.104.0/23 — AS399358 (Anthropic), 160.79.108.0/22 — AS16509 (Amazon). Claude-User ходит из части Google Cloud, но с того же AS396982 идут и подделки, так что исключение по ASN пропустило бы их вместе с настоящим Claude.

Подделку видно и по подписи в конце User-Agent, если присмотреться. <!--email_off-->Настоящий заканчивает User-Agent на `+claude-user@anthropic.com`. Поддельный из Google Cloud писал `+claudebot@anthropic.com`.<!--/email_off-->

Неделя 17–23 октября, по выборке событий файрвола:

| Что остановило правило | Запросов |
|---|---|
| Все срабатывания | 1 042 |
| Поддельные боты из Google Cloud, искали `/.env`, `/.env.local`, `/.gitlab-ci.yml` | 911 |
| Настоящий Claude-User, все до правки | 10 |

После правки Claude-User с этих адресов получал ответы 200.

## Что не сработало

- **API-токен Cloudflare, который у меня уже был**. Он выпущен под аналитику и ответил `Authentication error`: дата начала действия у него стоит в 2027 году. Тот же GraphQL я выполнил из вкладки дашборда, где уже был вход, через его собственный `/api/v4/graphql`.
- **Топ ASN у подделок**. На моей бесплатной зоне GraphQL отказал в `clientAsn`, поэтому даю страны. ASN есть только в дашборде, построчно.
- **Проверка правила через API до публикации**. Старый эндпоинт `filters/validate-expr` ответил 404. Синтаксис я взял из примеров документации и правило не разворачивал, так что на бесплатной зоне оно пока не проверено.
- **Перенос цифр по зоне на каждый сайт**. История зоны — подделки повсюду и охота за `.env` — на voice.smolevich.com не подтвердилась. Там почти все неподтверждённые запросы оказались PerplexityBot на настоящих страницах.
- **Считать `.png` и `.mp3` зондами**. Мой первый фильтр путей ловил всё с расширением файла. Тринадцать «зондов» оказались картинками и аудио с моих же страниц.

## Проверить

- Выполните запрос GraphQL выше за вчера по своему хосту и посчитайте неподтверждённые строки. Потом посмотрите, на какие пути они шли, и сравните со своим sitemap.
- Отправьте подделку сами: `curl -A "GPTBot/1.1" https://your-site/`. В следующей выгрузке она должна появиться с пустой `verifiedBotCategory`.
- После того как развернёте правило, повторите тот же `curl`. Cloudflare должен ответить 403, а блок появится в **Security** → **Analytics** → **Events**.
- Проверьте, что подтверждённые боты проходят. Их категории по-прежнему видны в фильтре вкладки **Traffic**.
- Строки PerplexityBot прочитайте отдельно. В **Sampled logs** на дашборде у каждого запроса виден IP, сверьте его с `perplexitybot.json`, прежде чем решать. Мои выглядели настоящими по имени и по пути, а IP у меня для них не было.

Настройки доступа и кому принадлежит какой агент: [AI-crawler и llms.txt](/ru/geo/llms-txt-and-crawlers/). Тот же вопрос к логу nginx: [кто к вам на самом деле ходит](/ru/geo/who-actually-crawls-you/).
