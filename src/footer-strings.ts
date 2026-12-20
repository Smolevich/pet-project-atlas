/**
 * Подписи под текстом страницы, по локали. Всё остальное на русских страницах
 * локализовано, а две ссылки на GitHub оставались английскими; блок источников
 * пришёл сюда же, чтобы наборов подписей не стало два.
 */
export type FooterStrings = {
  /** Ссылка на редактирование страницы в репозитории. */
  edit: string;
  /** Ссылка на issue «страница не помогла». */
  didNotHelp: string;
  /** Заголовок этого issue: получает адрес страницы, которую читатель видел. */
  issueTitle: (page: string) => string;
  /** Справка к плагину: каталоги Claude и OpenAI ждут её рядом с сайтом. */
  privacy: string;
  /** Адрес справки: у неё, как и у условий, есть русская версия (PP-2465). */
  privacyHref: string;
  /** Абзац о счётчике визитов на странице справки своего языка. */
  dataWeCollect: string;
  dataWeCollectHref: string;
  terms: string;
  /** Адрес условий: у них есть русская версия. */
  termsHref: string;
  /** Строка копирайта, единая на сайтах студии (PP-920): head + ссылка «LaVioLab» + tail. */
  copyrightHead: string;
  copyrightTail: string;
  /** Заголовок блока источников. */
  sources: string;
  /** Пометка у собственного замера: публичной ссылки у него нет. */
  ownMeasurement: string;
  /** Начало строки с датой замера, дальше идёт сама дата. */
  figuresRead: string;
  /** Дата из updated: словами. UTC, иначе день уезжает на местном поясе. */
  formatDate: (date: Date) => string;
  /** Область замера словом языка читателя: property → «ресурс». */
  scopeWord: (scope: string) => string;
  /** То же во множественном: шесть таблиц одной базы — одна строка, не шесть. */
  scopeWordPlural: (scope: string) => string;
  /** Хвост строки замера: получает уже собранную дату. */
  measuredOn: (date: string) => string;
};

// Область замера хранится по-английски — так её проверяют линтер и схема. На
// русской странице английское "property" рядом с русской фразой читается как
// недоперевод, поэтому слово подменяется на показе. Значения не выдуманные:
// «ресурс» — то, как property называет русский интерфейс Search Console.
const RU_SCOPES: Record<string, string> = {
  property: 'ресурс',
  account: 'аккаунт',
  project: 'проект',
  site: 'сайт',
  repo: 'репозиторий',
  workspace: 'рабочее пространство',
  dataset: 'набор данных',
  // instance в атласе всегда адрес панели, которую надо открыть, — так и пишем.
  instance: 'адрес',
  channel: 'канал',
  bot: 'бот',
  table: 'таблица',
};

// Шесть таблиц одной базы, снятые в один день, — это одна строка источника, а
// не шесть одинаковых. Для неё нужно множественное число.
const RU_SCOPES_PLURAL: Record<string, string> = {
  property: 'ресурсы',
  account: 'аккаунты',
  project: 'проекты',
  site: 'сайты',
  repo: 'репозитории',
  workspace: 'рабочие пространства',
  dataset: 'наборы данных',
  instance: 'адреса',
  channel: 'каналы',
  bot: 'боты',
  table: 'таблицы',
};

function dateFormatter(tag: string): (date: Date) => string {
  const formatter = new Intl.DateTimeFormat(tag, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (date) => formatter.format(date);
}

const EN: FooterStrings = {
  edit: 'Suggest an edit',
  didNotHelp: 'This did not help',
  issueTitle: (page) => `Did not help: ${page}`,
  privacy: 'Privacy',
  privacyHref: '/privacy/',
  dataWeCollect: 'What data we collect',
  dataWeCollectHref: '/privacy/#what-data-we-collect',
  terms: 'Terms of use',
  termsHref: '/terms/',
  copyrightHead: '© 2026 Pet Project Atlas developed by ',
  copyrightTail: '. All rights reserved.',
  sources: 'Sources',
  ownMeasurement: 'own measurement',
  figuresRead: 'Figures on this page were read on',
  formatDate: dateFormatter('en-GB'),
  scopeWord: (scope) => scope,
  scopeWordPlural: (scope) => `${scope}s`,
  measuredOn: (date) => `read ${date}`,
};

const RU: FooterStrings = {
  edit: 'Предложить правку',
  didNotHelp: 'Страница не помогла',
  issueTitle: (page) => `Страница не помогла: ${page}`,
  privacy: 'Конфиденциальность',
  privacyHref: '/ru/privacy/',
  dataWeCollect: 'Какие данные мы собираем',
  dataWeCollectHref: '/ru/privacy/#kakie-dannye-my-sobiraem',
  terms: 'Условия использования',
  termsHref: '/ru/terms/',
  copyrightHead: '© 2026 Pet Project Atlas разработано ',
  copyrightTail: '. Все права защищены.',
  sources: 'Источники',
  ownMeasurement: 'свой замер',
  figuresRead: 'Цифры на странице сняты',
  formatDate: dateFormatter('ru-RU'),
  scopeWord: (scope) => RU_SCOPES[scope] ?? scope,
  scopeWordPlural: (scope) => RU_SCOPES_PLURAL[scope] ?? RU_SCOPES[scope] ?? scope,
  measuredOn: (date) => `снято ${date}`,
};

/** Куда ведёт «LaVioLab» в строке копирайта: на GEO-услугу студии, на обеих локалях (решение Любы, PP-920). */
export const COPYRIGHT_STUDIO_HREF = 'https://laviolab.com/ru/geo-prodvizhenie/';

/** Корневая локаль (undefined) и любая незнакомая читают английский набор. */
export function footerStringsFor(locale?: string): FooterStrings {
  return locale === 'ru' ? RU : EN;
}
