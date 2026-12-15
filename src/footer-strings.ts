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
  /** Абзац о счётчике визитов на /privacy/: русский — отдельным блоком той же страницы. */
  dataWeCollect: string;
  dataWeCollectHref: string;
  terms: string;
  /** Адрес условий: у них есть русская версия, у privacy — нет. */
  termsHref: string;
  /** Подпись перед ссылкой на студию: атлас — информационный проект, студия его издаёт. */
  publishedBy: string;
  /** Главная студии на языке читателя; JSON-LD и llms.txt держат корневой адрес. */
  studioHref: string;
  /** Ссылка на GEO-услугу студии: страница есть только по-русски, английская подпись это говорит. */
  geoService: string;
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
  dataWeCollect: 'What data we collect',
  dataWeCollectHref: '/privacy/#what-data-we-collect',
  terms: 'Terms of use',
  termsHref: '/terms/',
  publishedBy: 'Published by',
  studioHref: 'https://laviolab.com/',
  geoService: 'GEO promotion (in Russian)',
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
  dataWeCollect: 'Какие данные мы собираем',
  dataWeCollectHref: '/privacy/#kakie-dannye-my-sobiraem',
  terms: 'Условия использования',
  termsHref: '/ru/terms/',
  publishedBy: 'Издатель —',
  studioHref: 'https://laviolab.com/ru/',
  geoService: 'GEO-продвижение',
  sources: 'Источники',
  ownMeasurement: 'свой замер',
  figuresRead: 'Цифры на странице сняты',
  formatDate: dateFormatter('ru-RU'),
  scopeWord: (scope) => RU_SCOPES[scope] ?? scope,
  scopeWordPlural: (scope) => RU_SCOPES_PLURAL[scope] ?? RU_SCOPES[scope] ?? scope,
  measuredOn: (date) => `снято ${date}`,
};

/** Русская страница GEO-услуги студии: одна на обе локали атласа. */
export const GEO_SERVICE_HREF = 'https://laviolab.com/ru/geo-prodvizhenie/';

/** Корневая локаль (undefined) и любая незнакомая читают английский набор. */
export function footerStringsFor(locale?: string): FooterStrings {
  return locale === 'ru' ? RU : EN;
}
