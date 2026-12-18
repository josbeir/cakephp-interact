---
title: Installation
description: Install the plugin from Packagist in a CakePHP application and load its helper with the included browser runtime.
---

# Installation

You need PHP 8.5, CakePHP 5.4 or later in the 5.x series, and Composer.
The package includes Alpine and the browser script, so the standard setup
needs no Node.js or npm. If your app already starts Alpine, [use your
existing instance](#application-owned-alpine) after step 3.

## 1. Install the package {#install-in-your-application}

For the [Quickstart](/getting-started), run this command in your application
directory. It installs `dev-main`, the development branch with inline `render()` support.

```sh
composer require josbeir/cakephp-interact:dev-main --with-all-dependencies
```

::: details Using a tagged release or CakePHP 6?

Choose **one** of these commands instead of `dev-main`.

For a [tagged 0.2.x release](https://packagist.org/packages/josbeir/cakephp-interact)
on CakePHP 5, use the command below. The API is experimental. If your package
doesn’t include `ServerHelper`, use a [separate template](/guide/islands#template-convention)
for the counter.

```sh
composer require josbeir/cakephp-interact:^0.2 --with-all-dependencies
```

For CakePHP 6 development with PHP 8.5, use the `cake6` branch.

```sh
composer require josbeir/cakephp-interact:dev-cake6 --with-all-dependencies
```

:::

## 2. Load the plugin {#load-the-plugin}

In `src/Application.php`, import the plugin and load it in `bootstrap()`.

```php
use Interact\InteractPlugin;

// In bootstrap(), after parent::bootstrap()
$this->addPlugin(InteractPlugin::class);
```

## 3. Load the helper {#load-the-helper}

In `src/View/AppView.php`, register the helper so your templates can call
`$this->Interact->render()`.

```php
use Interact\View\Helper\InteractHelper;

// In initialize(), after parent::initialize()
$this->addHelper('Interact', ['className' => InteractHelper::class]);
```

## 4. Load the browser script {#build-the-browser-runtime}

The helper queues the script once per page. Check `templates/layout/default.php`
for this line, usually in `<head>`. Add it if it’s missing.

```php
<?= $this->fetch('script') ?>
```

If your application already starts Alpine, keep that line and
[register Interact with your existing instance](#application-owned-alpine).
Otherwise, open `/interact/js/runtime.js` under your app’s base URL.
You should see JavaScript.

If your web server serves `webroot/` directly and the file is missing,
link the plugin assets and try the URL again.

```sh
bin/cake plugin assets symlink Interact
```

[Check the asset setup](/troubleshooting#the-page-renders-but-buttons-do-nothing)
if you still get HTML or a 404. Deploy the matching `webroot/` assets
whenever you update the plugin.

<span id="keep-the-update-route-protected"></span>

## Try it

[Build the Quickstart counter](/getting-started) and click **Add one**.
The count should change from zero to one without a page reload.

Interact registers the update route automatically. If you limit middleware
to specific routes, include island updates in your [CSRF and access
checks](/security#application-middleware-remains-authoritative).

## Already using Alpine? {#application-owned-alpine}

Only follow these steps if your app already starts Alpine. Use Alpine 3.17.4
or later in the 3.x series for asynchronous submit handlers. You’ll need
Node 24.11+ or Node 26+ and your application’s JavaScript build.

Keep `<?= $this->fetch('script') ?>` in the layout for page metadata.
Disable the bundled script in `config/app.php` so Alpine only starts once.

```php
'Interact' => [
    'assets' => ['script' => false],
],
```

You can also set [`autoScript: false`](/configuration#existing-helper-options)
on the helper. From the application root, build and install the module.

```sh
cd vendor/josbeir/cakephp-interact
npm ci
npm run build
cd ../../..
npm install ./vendor/josbeir/cakephp-interact @alpinejs/csp
```

Register Interact before your existing `Alpine.start()` call.

```ts
import Alpine from '@alpinejs/csp';
import interact from '@josbeir/cakephp-interact';

Alpine.plugin(interact);
Alpine.start();
```

Load this entry with your bundler. If you use standard `alpinejs`, check its
[Content Security Policy requirements](/guide/alpine#csp-build). For timing
overrides, see [`createInteract()`](/configuration#javascript-configuration).
Rebuild the module and refresh the local dependency after Composer updates.

<span id="enhanced-navigation-setup"></span>

For [enhanced navigation](/directives/navigate), mark your versioned entry
with [`x-interact:asset="reload"`](/directives/asset#reload-on-asset-changes)
or [set a navigation version](/configuration#navigation-compatibility).
The bundled script handles version tracking automatically.

<span id="prepare-the-plugin-checkout"></span>

::: details Developing Interact from a local checkout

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

:::
