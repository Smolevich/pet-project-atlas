// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import { SECTIONS } from './scripts/lib/sections.mjs';
import { isFallbackPath, readAstroPageFiles, readDocFiles, writtenTranslations } from './scripts/lib/locales.mjs';
import { lastmodByPath } from './scripts/lib/sitemap.mjs';
import rehypeMermaid from '@beoe/rehype-mermaid';
import site from './src/seo/site.json' with { type: 'json' };

const DOCS = new URL('./src/content/docs/', import.meta.url);
const PAGES = new URL('./src/pages/', import.meta.url);
const WRITTEN_TRANSLATIONS = writtenTranslations([...readDocFiles(DOCS), ...readAstroPageFiles(PAGES)]);
const LASTMOD = lastmodByPath(DOCS);

export default defineConfig({
  site: site.url,
  // Схемы рисуются в сборке и уезжают в HTML готовым SVG: читателю ноль
  // килобайт скриптов, и диаграмма видна без JavaScript. Плата — chromium в
  // CI, он там кешируется между запусками.
  markdown: {
    rehypePlugins: [
      [
        rehypeMermaid,
        {
          strategy: 'inline',
          // Цвета mermaid вшивает в SVG инлайновыми стилями, а сборка одна на
          // обе темы. Поэтому здесь только нейтральная заготовка, а настоящие
          // цвета навешивает CSS в atlas.css по переменным Starlight.
          mermaidConfig: {
            theme: 'base',
            // Ширину узла mermaid считает при рендере, шрифтом, который найдёт
            // в chromium. `inherit` там разрешался в один шрифт, а на сайте
            // текст рисовался другим — и подписи не влезали в фигуру, вторая
            // строка обрезалась целиком. Поэтому шрифт назван явно и тот же
            // самый навязан в CSS: метрики совпадают, обрезать нечего.
            fontFamily: 'Arial, Helvetica, sans-serif',
            flowchart: { htmlLabels: true, padding: 12, nodeSpacing: 45, rankSpacing: 55 },
            themeVariables: {
              primaryColor: 'transparent',
              primaryBorderColor: '#888',
              primaryTextColor: '#888',
              lineColor: '#888',
              secondaryColor: 'transparent',
              tertiaryColor: 'transparent',
              background: 'transparent',
            },
          },
        },
      ],
    ],
  },
  integrations: [
    starlight({
      title: site.langs.en.siteName,
      logo: { src: './src/assets/atlas-mark.png', alt: site.langs.en.siteName },
      favicon: '/favicon.png',
      head: [
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' } },
        { tag: 'meta', attrs: { name: 'msvalidate.01', content: '5F55D7A2152CCFDADEF688126E19B462' } },
        { tag: 'meta', attrs: { name: 'yandex-verification', content: '5a0a34dd5c082d1a' } },
      ],
      description: site.langs.en.siteDescription,
      editLink: { baseUrl: 'https://github.com/Smolevich/pet-project-atlas/edit/main/' },
      lastUpdated: true,
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        ru: { label: 'Русский', lang: 'ru' },
      },
      components: {
        Head: './src/components/Head.astro',
        Footer: './src/components/Footer.astro',
        LanguageSelect: './src/components/LanguageSelect.astro',
        FallbackContentNotice: './src/components/FallbackContentNotice.astro',
      },
      routeMiddleware: './src/routeData.ts',
      customCss: ['./src/styles/atlas.css'],
      sidebar: SECTIONS.map(({ slug, label, ru }) => ({
        label,
        translations: { ru },
        items: [{ autogenerate: { directory: slug } }],
      })),
    }),
    // Свой sitemap вместо starlight-овского: тот кладёт в карту все русские
    // адреса, включая непереведённые. Starlight подключает интеграцию только
    // если её нет в конфиге, так что этот вызов её и заменяет — i18n повторяет
    // его настройку, filter добавляет отсев. Альтернат в карте столько же,
    // сколько адресов дожило до фильтра, так что пары чинятся заодно.
    sitemap({
      i18n: { defaultLocale: 'root', locales: { root: 'en', ru: 'ru' } },
      filter: (url) => !isFallbackPath(new URL(url).pathname, WRITTEN_TRANSLATIONS),
      serialize(item) {
        const lastmod = LASTMOD.get(new URL(item.url).pathname);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
  ],
});
