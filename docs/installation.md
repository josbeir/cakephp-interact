---
title: Installation
description: Install the plugin from Packagist in a CakePHP application and load its helper with the included browser runtime.
---

# Installation

Use PHP 8.5, CakePHP 5.4 or later in the 5.x series, and Composer.
Interact 0.2.x is experimental. The package includes the browser runtime
and Alpine. You only need Node if you [bundle Alpine yourself](#application-owned-alpine).

## Install in your application

To follow the [Quickstart](/getting-started) with inline `render()`, install
the development branch from your CakePHP application directory.

```sh
composer require josbeir/cakephp-interact:dev-main --with-all-dependencies
```

If you use [tagged 0.2.x releases](https://packagist.org/packages/josbeir/cakephp-interact),
install with `^0.2` instead. For packages without `ServerHelper`, follow the
[separate template instructions](/guide/islands#template-convention).

```sh
composer require josbeir/cakephp-interact:^0.2 --with-all-dependencies
```

::: details CakePHP 6
For CakePHP 6, use the development branch with PHP 8.5.

```sh
composer require josbeir/cakephp-interact:dev-cake6 --with-all-dependencies
```
:::

To try the examples outside your application, [run the demo](/demo).

## Load the plugin

In `src/Application.php`, add the import with the other imports. Register the
plugin in `bootstrap()` after `parent::bootstrap()`.

```php
use Interact\InteractPlugin;

// Inside bootstrap()
$this->addPlugin(InteractPlugin::class);
```

## Load the helper

In `src/View/AppView.php`, register the helper alongside your existing helpers.

```php
use Interact\View\Helper\InteractHelper;

// Inside initialize(), after parent::initialize()
$this->addHelper('Interact', ['className' => InteractHelper::class]);
```

## Browser runtime {#build-the-browser-runtime}

The helper queues the script once per page. Check that your layout prints
the script block, usually in `<head>` in `templates/layout/default.php`.

```php
<?= $this->fetch('script') ?>
```

If your web server serves the application webroot directly, link the plugin assets.

```sh
bin/cake plugin assets symlink Interact
```

Visit `/interact/js/runtime.js` under your app’s base URL. You should see
JavaScript. [Check the asset setup](/troubleshooting#the-page-renders-but-buttons-do-nothing)
if you get HTML or a 404. Deploy the matching `webroot/` assets whenever you
update the plugin.

## Keep the update route protected

The plugin registers `POST /_interact/update` (`interact:update`). Run CakePHP’s
error handler, routing, body parser, CSRF and authentication middleware on
this route. Apply the same access checks as the page that hosts the island.
The helper sends the page’s CSRF token with same-origin updates.

[Build your first island](/getting-started).

## Application-owned Alpine

If your app already starts Alpine, register Interact with that instance
to avoid starting Alpine twice. Use Alpine 3.17.4 or later in the 3.x series
for support for asynchronous submit handlers.

This setup needs **Node 24.11+ or Node 26+** and a JavaScript build.
From your application directory, build the module and install it locally.

```sh
cd vendor/josbeir/cakephp-interact
npm ci
npm run build
cd ../../..
```

```sh
npm install ./vendor/josbeir/cakephp-interact @alpinejs/csp
```

Set [`Interact.assets.script`](/configuration#browser-assets) to `false` in your
application configuration so the standalone runtime is not included:

```php
'Interact' => [
    'assets' => ['script' => false],
],
```

The helper's `autoScript: false` option also disables automatic runtime inclusion.

Register the plugin before your application's existing `Alpine.start()`:

```ts [Application JavaScript entry]
import Alpine from '@alpinejs/csp';
import interact from '@josbeir/cakephp-interact';

Alpine.plugin(interact);
Alpine.start();
```

Load this entry using your application's bundler. Use one Alpine instance per
page; omit the standalone Interact script for this integration. If you use
standard `alpinejs` instead, its expression evaluator has different CSP needs.
For enhanced navigation, mark the versioned entry with
[x-interact:asset="reload"](/directives/asset#reload-on-asset-changes) or set
[`Interact.navigationVersion`](/configuration#navigation-compatibility) for each
incompatible build.
Use [`createInteract()`](/configuration#javascript-configuration) to override shared
browser timing defaults. Repeat the module build and refresh your application's dependency after Composer
updates the plugin.

## Prepare the plugin checkout

For plugin development, you can use a local checkout instead of the Packagist
package. Install Node 24.11+ or Node 26+, clone the plugin next to your application,
then build its assets:

```sh
git clone https://github.com/josbeir/cakephp-interact.git
cd cakephp-interact
npm ci
npm run build
```

From your application's root directory, configure the sibling checkout as a path
repository before running the Composer installation commands above:

```sh
composer config repositories.interact path ../cakephp-interact
```

Build assets in that checkout. For application-owned Alpine, use
`npm install ../cakephp-interact @alpinejs/csp` instead of the vendor path.

## Enhanced navigation setup

The Interact installer includes its internal navigation integration. No additional JavaScript dependency or stylesheet is needed. Keep rendering the [configured script block](/configuration#browser-assets) even with `assets.script: false`: the helper supplies document compatibility metadata for the npm integration too.

Use [x-interact:navigate](/directives/navigate) to opt individual links in. The default plugin middleware marks complete HTML responses after application middleware. Missing metadata, unsupported pages, and incompatible document policies use native navigation.
