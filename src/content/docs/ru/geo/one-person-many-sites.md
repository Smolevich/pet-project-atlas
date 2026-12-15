---
title: Один человек, много сайтов
sidebar:
  order: 7
description: Как разметить несколько сайтов одного автора, чтобы поисковик и ассистент видели одного человека и одну студию, а не однофамильцев.
updated: 2026-12-15
sources:
  - curl, site voice.smolevich.com, measured 2026-12-15
  - curl, site smolevich.com, measured 2026-12-15
  - Тип Person и его свойства — https://schema.org/Person
  - Organization и свойство founder — https://schema.org/Organization
  - ServiceChannel и availableLanguage — https://schema.org/ServiceChannel
  - Schema Markup Validator — https://validator.schema.org/
  - Rich Results Test от Google — https://search.google.com/test/rich-results
---

## Что решаем

У меня 7 сайтов: личный, несколько продуктов и сайт студии. Каждый описывал меня по-своему. На одном я был «Founder в Voice AI», на другом студия стояла среди моих профилей, третий придумал мне собственный ID.

Поисковик, читая это, видит нескольких людей с похожими именами. Ассистент на вопрос «кто это сделал» вынужден гадать.

Представьте визитки. Семь карточек с «Стас», «Станислав» и ником не доказывают, что это один человек. Наклейте на каждую один и тот же номер паспорта и один список «где меня найти» — и любой, кто их соберёт, всё поймёт.

В разметке schema.org номер паспорта — это `@id`. Список «где меня найти» — `sameAs`. Паспорт выдаётся один раз, на главном сайте, а остальные сайты на него ссылаются.

## Шаги

1. Выберите себе один `@id` и больше его не меняйте: главный сайт плюс `#person`, например `https://smolevich.com/#person`. Не `#founder`, не `#author` и не ID на домене продукта.

2. Положите короткий `Person` с этим `@id` на каждый сайт. Полная биография живёт только на главном. В копии те же `url`, `alternateName` и `sameAs`, буква в букву.

   ```json
   {
     "@type": "Person",
     "@id": "https://smolevich.com/#person",
     "name": "Stanislav Shupilkin",
     "alternateName": ["Станислав Шупилкин", "Smolevich"],
     "url": "https://smolevich.com/",
     "affiliation": { "@id": "https://laviolab.com/#organization" },
     "sameAs": ["https://github.com/Smolevich", "https://www.linkedin.com/in/…"]
   }
   ```

3. В `sameAs` — только внешние профили: соцсети, GitHub, каталоги. Не свой `url` и не сайт своей студии. Студия идёт в `affiliation`.

4. Пусть продукты ссылаются на вас. У `Organization` продукта — `founder` голой ссылкой. Из `Person` на сайтах продуктов уберите `jobTitle` и `worksFor`: продуктов у вас больше одного.

   ```json
   {
     "@type": "Organization",
     "@id": "https://voice.smolevich.com/#org",
     "founder": { "@id": "https://smolevich.com/#person" },
     "parentOrganization": { "@id": "https://laviolab.com/#organization" }
   }
   ```

5. На каждом сайте — один узел `WebSite` с `@id` вида `https://домен/#website`. Он одинаковый на всех языковых версиях: язык меняет текст страницы, вывеска остаётся прежней.

6. На каждой странице — один узел страницы. Тип `WebPage`, для страницы «о проекте» `AboutPage`, для личной страницы `ProfilePage`. `@id` — canonical-адрес плюс `#webpage`. `inLanguage` — язык этой страницы, `isPartOf` — ссылка на `#website` сайта.

7. Повторное упоминание узла — только ссылкой `{"@id": "…"}`, вторую полную копию не пишем. Каждый узел, на который вы ссылаетесь, должен где-то на странице существовать, хотя бы с `@type` и `name`.

8. Если продаёте услугу, не путайте её языки с языками сайта. Они пишутся в цепочку `Service → availableChannel → ServiceChannel → availableLanguage`.

## Что не сработало

На сайте продукта был свой `Person` с локальным ID `#founder`. Для краулера это второй человек. Я заменил его ссылкой на общий `#person`.

React на личном сайте после загрузки дорисовывал вторую копию всего графа поверх той, что уже была в HTML. Сырой HTML выглядел чисто. Два графа показал только headless-браузер, так что теперь я сравниваю страницу до и после JavaScript.

Старый unit-тест ждал прежний список `sameAs`. Проверки в pull request его не запускали, мерж прошёл зелёным, а деплой упал. Теперь разметка и её тест меняются в одном pull request.

Я поставил `affiliation` на `Service`. Это свойство людей и организаций, и валидатор ругался на каждой странице услуги. Чинить пришлось общий шаблон: правка по одной странице вернулась бы с первой же новой услугой.

Оба валидатора стоят за Google, и он отвечает на частые запросы капчей. Скрипт её не пройдёт, так что последнюю проверку человек делает руками.

## Проверить

Сначала читайте сырой HTML. Краулеры и большинство AI-фетчеров JavaScript не выполняют.

```bash
curl -s https://voice.smolevich.com/about \
  | grep -o '"@type":"[A-Za-z]*"' | sort | uniq -c
```

На каждой странице должны быть один `WebSite`, один узел страницы и человек под общим `@id`.

Потом откройте страницу в headless-браузере и соберите все блоки JSON-LD `<script>`. Если после JavaScript их больше, чем в сыром HTML, где-то дорисовывается дубль.

Пройдите по `sitemap.xml` и посчитайте узлы на каждом адресе, а не только на главной. Сравните у человека `@id`, `url`, `alternateName` и `sameAs` на всех сайтах.

В конце — [Schema Markup Validator](https://validator.schema.org/) и [Rich Results Test](https://search.google.com/test/rich-results) от Google. Цель — ноль ошибок на каждой странице.
