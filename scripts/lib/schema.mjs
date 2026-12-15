/**
 * JSON-LD атласа одним графом: сайт, страница, статья, хлебные крошки и процедура.
 * Чистая часть — на вход данные страницы, на выход объект. Рендер — в
 * src/components/Head.astro.
 *
 * Зачем вообще: на /geo/citable-pages/ восьмым шагом стоит `sameAs` — список
 * профилей, который сшивает разрозненные упоминания в одну сущность. У самого
 * атласа разметки не было ни строчки.
 *
 * Живёт в scripts/, потому что npm test запускает только scripts/**\/*.test.mjs,
 * а разметка ломается молча: сломанный @id никто не заметит до следующего аудита.
 */

import site from '../../src/seo/site.json' with { type: 'json' };
import { SECTIONS } from './sections.mjs';

const CONTEXT = 'https://schema.org';

/** Автор — Стас, один узел на всех сайтах: описан на smolevich.com, здесь только ссылка. */
const PERSON_ID = site.authorId;

const idAt = (base, fragment) => new URL(`#${fragment}`, base).href;

// Корень локали Starlight отдаёт как '/ru', а страница лежит по '/ru/'. Без
// слеша и @id, и url узла указали бы на адрес, которого на сайте нет.
const directoryUrl = (url) => (url.endsWith('/') ? url : `${url}/`);

/**
 * Один узел WebSite на весь сайт: одинаковый @id, url и состав на всех страницах и
 * языках (ТЗ Любы, PP-2294) — разные @id у языковых веток делали из одного сайта два.
 * Языки сайта — массивом inLanguage, язык страницы — в её статье. Описание одно, на
 * основном языке. Атлас — сайт, а не организация (ревью PP-2271): автор — Стас,
 * издатель — студия LaVioLab по её @id; creator не дублирует author. sameAs нет:
 * репозиторий — исходный код, а не сам ресурс. dateModified у сайта нет: даты — у статей.
 */
export function websiteNode({ siteRoot, name }) {
  const root = directoryUrl(siteRoot);
  const w = site.website;
  return {
    '@type': 'WebSite',
    '@id': idAt(root, 'website'),
    url: root,
    name,
    alternateName: w.alternateName,
    description: w.description,
    inLanguage: w.inLanguage,
    image: w.image,
    about: w.about.map((name) => ({ '@type': 'Thing', name })),
    author: { '@id': PERSON_ID },
    publisher: w.publisher,
  };
}

/**
 * Страница атласа — TechArticle: не заметка и не новость, а процедура с шагами
 * и проверкой. dateModified ставится только из `updated:` во frontmatter.
 * Даты публикации у страниц нет, и подставлять вместо неё дату сборки нельзя:
 * выдуманная свежесть хуже отсутствующей.
 */
export function articleNode({ url, headline, description, inLanguage, dateModified, siteRoot }) {
  return {
    '@type': site.pages.article.schemaType,
    '@id': idAt(url, 'article'),
    url,
    headline,
    ...(description ? { description } : {}),
    inLanguage,
    ...(dateModified ? { dateModified } : {}),
    author: { '@id': PERSON_ID },
    isPartOf: { '@id': idAt(directoryUrl(siteRoot), 'website') },
  };
}

/**
 * Хлебные крошки повторяют реальный маршрут: корень локали, раздел, страница.
 * Раздел на своей index-странице не дублируется вторым пунктом.
 */
export function breadcrumbNode({ url, headline, localeRoot, siteName, section }) {
  const root = directoryUrl(localeRoot);
  const items = [{ name: siteName, item: root }];

  if (section && section.url !== url) items.push({ name: section.name, item: section.url });
  if (url !== root) items.push({ name: headline, item: url });

  return {
    '@type': 'BreadcrumbList',
    '@id': idAt(url, 'breadcrumbs'),
    itemListElement: items.map(({ name, item }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item,
    })),
  };
}

/**
 * HowTo появляется только там, где внутри обязательного блока Steps/Шаги есть
 * настоящие H3-подшаги. Текст шага остаётся на странице; разметка ведёт к его
 * устойчивому якорю и не выдумывает время, цену или результат.
 */
export function howToNode({ url, headline, description, inLanguage, steps }) {
  if (!steps?.length) return null;

  return {
    '@type': 'HowTo',
    '@id': idAt(url, 'how-to'),
    name: headline,
    ...(description ? { description } : {}),
    inLanguage,
    step: steps.map(({ name, url: stepUrl }, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name,
      text: name,
      url: stepUrl,
    })),
  };
}

/**
 * Темы главной — нумерованные разделы маршрута, которые она показывает картой и
 * карточками, на языке страницы и без номера шага: номер — порядок, а не тема.
 */
export function routeTopics(lang) {
  return SECTIONS.filter((section) => /^\d+\. /.test(section.label)).map((section) =>
    (lang === 'ru' ? section.ru : section.label).replace(/^\d+\. /, ''),
  );
}

/**
 * Узел самой страницы (ТЗ PP-2295): один на каждую языковую версию, url — её canonical.
 * Главная сущность — статья страницы, если она есть; у витрины без статьи только темы.
 * Картинки нет: og-карточка — превью для соцсетей, а не изображение содержания.
 * dateModified — та же дата из `updated:`, что у статьи; без неё даты нет вовсе.
 */
export function webPageNode({ url, name, description, inLanguage, about, siteRoot, article, breadcrumb }) {
  return {
    '@type': 'WebPage',
    '@id': idAt(url, 'webpage'),
    url,
    name,
    ...(description ? { description } : {}),
    inLanguage,
    isPartOf: { '@id': idAt(directoryUrl(siteRoot), 'website') },
    ...(article ? { mainEntity: { '@id': article['@id'] } } : {}),
    ...(!article && about?.length ? { about: about.map((topic) => ({ '@type': 'Thing', name: topic })) } : {}),
    ...(breadcrumb ? { breadcrumb: { '@id': breadcrumb['@id'] } } : {}),
    ...(article?.dateModified ? { dateModified: article.dateModified } : {}),
  };
}

/**
 * Граф одной страницы. `page` опускается там, где статьи нет, — на главной с
 * hero и на 404: у них нет ни текста процедуры, ни даты. `webPage` нет только у 404.
 */
export function pageGraph({ siteRoot, localeRoot, siteName, webPage, page }) {
  const graph = [
    websiteNode({ siteRoot, name: siteName }),
    // Компактный узел автора на каждой странице: author ссылается на него по @id, полная биография — на smolevich.com/about/.
    site.website.person,
    // Компактный узел студии на каждой странице: WebSite.publisher ссылается на неё, ссылка разрешается
    // в графе самой страницы (ТЗ Любы 6395); полный узел — только на laviolab.com.
    site.website.studio,
  ];
  const article = page ? articleNode({ ...page, siteRoot }) : null;
  const breadcrumb = page
    ? breadcrumbNode({
        url: page.url,
        headline: page.headline,
        localeRoot,
        siteName,
        section: page.section,
      })
    : null;
  if (webPage) graph.push(webPageNode({ ...webPage, siteRoot, article, breadcrumb }));
  if (page) {
    graph.push(article, breadcrumb);
    const howTo = howToNode(page);
    if (howTo) graph.push(howTo);
  }
  return { '@context': CONTEXT, '@graph': graph };
}

/** Дата в ISO без времени: у `updated:` время не замеряют. */
export function isoDate(date) {
  return date ? date.toISOString().slice(0, 10) : undefined;
}
