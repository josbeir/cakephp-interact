import { defineConfig } from 'vitepress';
import {
  originRedirect,
  publicBase as base,
  publicUrl as hostname,
} from './publication';

const repository = 'https://github.com/josbeir/cakephp-interact';
const socialImage = new URL('branding/interact-mark.png', hostname).href;

export default defineConfig({
  title: 'CakePHP Interact',
  titleTemplate: ':title | CakePHP Interact',
  description:
    'Build interactive CakePHP pages with Alpine, PHP islands, and native templates.',
  lang: 'en-US',
  appearance: 'dark',
  base,
  srcExclude: ['public/**'],
  head: [
    ['script', {}, originRedirect],
    [
      'script',
      {
        'data-collect-dnt': 'true',
        async: '',
        src: 'https://scripts.simpleanalyticscdn.com/latest.js',
      },
    ],
    [
      'link',
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: `${base}branding/interact-mark.svg`,
      },
    ],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'CakePHP Interact' }],
    ['meta', { property: 'og:locale', content: 'en_US' }],
    ['meta', { property: 'og:image', content: socialImage }],
    ['meta', { property: 'og:image:type', content: 'image/png' }],
    ['meta', { property: 'og:image:width', content: '512' }],
    ['meta', { property: 'og:image:height', content: '512' }],
    ['meta', { property: 'og:image:alt', content: 'CakePHP Interact logo' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
    ['meta', { name: 'twitter:image', content: socialImage }],
    ['meta', { name: 'twitter:image:alt', content: 'CakePHP Interact logo' }],
  ],
  markdown: {
    theme: {
      light: 'github-light',
      dark: {
        name: 'interact-dark',
        type: 'dark',
        colors: {
          'editor.background': '#0e121b',
          'editor.foreground': '#e6edf6',
        },
        tokenColors: [
          {
            scope: ['comment', 'punctuation.definition.comment'],
            settings: { foreground: '#9aa7bb' },
          },
          {
            scope: ['keyword', 'storage'],
            settings: { foreground: '#a5b4fc' },
          },
          { scope: ['string'], settings: { foreground: '#a7d8b6' } },
          {
            scope: ['entity.name.function', 'support.function'],
            settings: { foreground: '#d3b5f4' },
          },
          {
            scope: ['variable', 'entity.name.tag'],
            settings: { foreground: '#9ed2ed' },
          },
          { scope: ['constant'], settings: { foreground: '#edc38b' } },
        ],
      },
    },
  },
  sitemap: { hostname },
  transformPageData(pageData) {
    const path = pageData.relativePath
      .replace(/(^|\/)index\.md$/, '$1')
      .replace(/\.md$/, '.html');
    const url = new URL(path, hostname).href;
    const title =
      pageData.titleTemplate === false
        ? pageData.title
        : `${pageData.title} | CakePHP Interact`;

    pageData.frontmatter.head ??= [];
    pageData.frontmatter.head.push(
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: pageData.description }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { name: 'twitter:title', content: title }],
      ['meta', { name: 'twitter:description', content: pageData.description }],
    );
  },
  transformHead({ pageData }) {
    if (pageData.isNotFound) {
      return [['meta', { name: 'robots', content: 'noindex' }]];
    }
  },
  lastUpdated: true,
  themeConfig: {
    logo: {
      src: '/branding/interact-mark.svg',
      alt: '',
      width: 24,
      height: 24,
    },
    nav: [
      { text: 'Documentation', link: '/' },
      { text: 'Demo', link: '/demo' },
      {
        text: 'Website',
        link: 'https://www.cakeinteract.dev/',
        target: '_self',
        noIcon: true,
      },
    ],
    sidebar: {
      '/': [
        {
          text: 'Getting started',
          collapsed: true,
          items: [
            { text: 'Introduction', link: '/' },
            { text: 'Installation', link: '/installation' },
            { text: 'Quickstart', link: '/getting-started' },
            { text: 'How it works', link: '/how-it-works' },
            { text: 'Alpine basics', link: '/guide/alpine' },
          ],
        },
        {
          text: 'Islands',
          collapsed: true,
          items: [
            { text: 'Creating an island', link: '/guide/islands' },
            { text: 'Properties', link: '/guide/state' },
            { text: 'Actions', link: '/guide/actions' },
            { text: 'Lifecycle', link: '/guide/lifecycle' },
            { text: 'Authorization', link: '/guide/authorization' },
          ],
        },
        {
          text: 'Forms and data',
          collapsed: true,
          items: [
            { text: 'Forms and validation', link: '/guide/forms' },
            { text: 'File uploads', link: '/guide/uploads' },
            { text: 'Pagination', link: '/guide/pagination' },
            { text: 'URL state', link: '/guide/url-state' },
            {
              text: 'Redirects and downloads',
              link: '/guide/redirects-and-downloads',
            },
            { text: 'Error handling', link: '/guide/failures' },
          ],
        },
        {
          text: 'Composing pages',
          collapsed: true,
          items: [
            { text: 'Page islands', link: '/guide/page-islands' },
            { text: 'Nested islands', link: '/guide/nesting' },
            { text: 'Events', link: '/guide/events' },
            { text: 'Lazy loading', link: '/guide/lazy-loading' },
          ],
        },
        {
          text: 'Streaming and realtime',
          collapsed: true,
          items: [
            { text: 'Streaming actions', link: '/guide/streaming' },
            { text: 'Realtime subscriptions', link: '/guide/realtime' },
            { text: 'Provider setup', link: '/guide/realtime-providers' },
          ],
        },
        {
          text: 'HTML directives',
          collapsed: true,
          items: [
            { text: 'All directives', link: '/directives/' },
            { text: 'x-interact:model', link: '/directives/model' },
            { text: 'x-interact:submit', link: '/directives/submit' },
            { text: 'x-interact:poll', link: '/directives/poll' },
            { text: 'x-interact:ignore', link: '/directives/ignore' },
            { text: 'x-interact:stream', link: '/directives/stream' },
            { text: 'x-interact:on', link: '/directives/on' },
            { text: 'x-interact:navigate', link: '/directives/navigate' },
            { text: 'x-interact:persist', link: '/directives/persist' },
            { text: 'x-interact:asset', link: '/directives/asset' },
          ],
        },
        {
          text: '$server',
          collapsed: true,
          items: [
            {
              text: 'Properties and methods',
              link: '/reference/server',
              docFooterText: '$server',
            },
            { text: 'Request lifecycle', link: '/reference/request-lifecycle' },
            { text: 'Requests and DOM updates', link: '/reference/browser' },
          ],
        },
        {
          text: 'PHP API',
          collapsed: true,
          items: [
            {
              text: 'Attributes and hooks',
              link: '/api',
              docFooterText: 'PHP API',
            },
            { text: 'Configuration', link: '/configuration' },
            { text: 'Conventions', link: '/guide/conventions' },
            { text: 'Rendering and helpers', link: '/reference/rendering' },
          ],
        },
        {
          text: 'Development',
          collapsed: true,
          items: [
            { text: 'Bake', link: '/guide/bake' },
            { text: 'Testing islands', link: '/guide/testing' },
            { text: 'Debugging', link: '/guide/debugging' },
            { text: 'Troubleshooting', link: '/troubleshooting' },
            { text: 'Security and deployment', link: '/security' },
          ],
        },
      ],
    },

    search: { provider: 'local' },
    outline: { level: [2, 3] },
    editLink: { pattern: `${repository}/edit/cake6/docs/:path` },
    socialLinks: [{ icon: 'github', link: repository }],
    footer: {
      message: `Released under the MIT License. <a href="${base}contributing.html">Contributing</a>`,
    },
  },
});
