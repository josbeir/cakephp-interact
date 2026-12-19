<p align="center">
  <img src="docs/public/branding/interact-mark.svg" width="160" height="160" alt="CakePHP Interact logo" />
  <br />
  <big><big><strong>CakePHP Interact</strong></big></big>
</p>

<p align="center">
  <a href="https://packagist.org/packages/josbeir/cakephp-interact"><img src="https://img.shields.io/packagist/dt/josbeir/cakephp-interact?label=Packagist%20downloads" alt="Packagist total downloads" /></a>
  <a href="https://github.com/josbeir/cakephp-interact/actions/workflows/quality.yml"><img src="https://github.com/josbeir/cakephp-interact/actions/workflows/quality.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://mago.carthage.software/"><img src="https://img.shields.io/badge/checked_with-Mago-f97316" alt="Checked with Mago" /></a>
  <a href="https://app.codecov.io/gh/josbeir/cakephp-interact"><img src="https://codecov.io/gh/josbeir/cakephp-interact/branch/main/graph/badge.svg" alt="Coverage" /></a>
</p>

<p align="center">
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&amp;logoColor=white" alt="TypeScript" /></a>
  <a href="https://www.viteplus.dev/"><img src="https://img.shields.io/badge/checked_with-Vite%2B-646cff" alt="Checked with Vite+" /></a>
  <a href="https://vitest.dev/"><img src="https://img.shields.io/badge/tested_with-Vitest-6e9f18?logo=vitest&amp;logoColor=white" alt="Tested with Vitest" /></a>
</p>

**Interactive CakePHP pages with Alpine and server-rendered PHP islands.**

Build live search, inline editors, and conditional fields with native CakePHP
templates and explicit PHP actions. Interact updates the owning region while
preserving local drafts, focus, and independent nested islands.

Use Alpine for local state, events, bindings, and transitions. Interact adds PHP
state, actions, and HTML updates through Alpine expressions and `x-interact:*`
directives. CakePHP owns queries, validation, authorization, and saving.

**[Website](https://www.cakeinteract.dev/) · [Read the documentation →](https://www.cakeinteract.dev/docs/)**

- [Why Interact?](https://www.cakeinteract.dev/docs/why.html)
- [Install the plugin](https://www.cakeinteract.dev/docs/installation.html)
- [Configuration](https://www.cakeinteract.dev/docs/configuration.html)
- [Build your first island](https://www.cakeinteract.dev/docs/getting-started.html)
- [Use Alpine with Interact](https://www.cakeinteract.dev/docs/guide/alpine.html)
- [Island conventions](https://www.cakeinteract.dev/docs/guide/conventions.html)
- [Explore the demo](https://www.cakeinteract.dev/docs/demo.html)
- [Look up the PHP API](https://www.cakeinteract.dev/docs/api.html)
- [Look up browser bindings and actions](https://www.cakeinteract.dev/docs/reference/browser.html)

Interact requires PHP 8.5, CakePHP 5.4 or later in the 5.x series, and a modern
browser. The [Composer package](https://packagist.org/packages/josbeir/cakephp-interact)
includes the browser runtime. You can get started without Node.js or npm.

For CakePHP 6.x development, see the [installation guide](https://www.cakeinteract.dev/docs/installation.html#install-in-your-application).

Contributor commands, quality gates, and documentation-site setup are in the
[contributing guide](https://www.cakeinteract.dev/docs/contributing.html).

[MIT License](LICENSE)
