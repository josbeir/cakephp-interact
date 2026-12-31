---
title: Installation
description: Install the development plugin from Packagist in a CakePHP application and load its helper with the included browser runtime.
---

# Installation

You need PHP 8.5, a CakePHP 6.x development application, and Composer.
The package includes Alpine and the browser script, so the standard setup
needs no Node.js or npm. If your app already starts Alpine, [use your
existing instance](#application-owned-alpine) after step 3.

## 1. Install the package {#install-in-your-application}

Run these commands from your CakePHP application’s root directory.
The stability settings allow CakePHP 6 development dependencies while
preferring stable releases where available.

```sh
composer config minimum-stability dev
composer config prefer-stable true
composer require josbeir/cakephp-interact:dev-cake6 --with-all-dependencies
```

## 2. Load the plugin {#load-the-plugin}

Run CakePHP’s `plugin load` command to add Interact to `config/plugins.php`.
Prefer to register it in `src/Application.php`? Use the **Manual** tab instead.

::: code-group

```sh [CLI]
bin/cake plugin load Interact
```

```php [Manual]
// src/Application.php, alongside the other imports
use Interact\InteractPlugin;

// In the Application class
public function bootstrap(): void
{
    parent::bootstrap();
    $this->addPlugin(InteractPlugin::class);

    // Keep the rest of your bootstrap code here.
}
```

:::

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

## Optional npm package {#typescript-components}

Install the npm package if you want TypeScript completions for `this.$server`
or your app starts Alpine. Composer includes the compiled JavaScript and
type declarations. Run this once from your application root after
`composer install`.

```sh
npm install ./vendor/josbeir/cakephp-interact/dist
```

In CI, run `composer install` before `npm ci` so npm can find the local
package. When you update Interact, rebuild your application’s assets.

If Interact starts Alpine, keep the bundled script enabled and import
the helper from `@josbeir/cakephp-interact/component`. This entry loads
no browser runtime. Try the [typed counter](/guide/alpine#typescript-components)
to see the helper in use.

## Already using Alpine? {#application-owned-alpine}

If your application already calls `Alpine.start()`, use the
[same npm package](#typescript-components) to register Interact on that
instance. Use Alpine 3.17.4 or later in the 3.x series for asynchronous
submit handlers.

Keep `<?= $this->fetch('script') ?>` in the layout for page metadata.
Disable the bundled script in `config/app.php` so Alpine only starts once.

```php
'Interact' => [
    'assets' => ['script' => false],
],
```

You can also set [`autoScript: false`](/configuration#existing-helper-options)
on the helper. Keep your existing Alpine import and register Interact before
`Alpine.start()`. This example uses the CSP build (`npm install @alpinejs/csp`).

```js
import Alpine from '@alpinejs/csp';
import interact from '@josbeir/cakephp-interact';

Alpine.plugin(interact);
Alpine.start();
```

Load this entry with your bundler. If you use standard `alpinejs`, check its
[Content Security Policy requirements](/guide/alpine#csp-build). For timing
overrides, see [`createInteract()`](/configuration#javascript-configuration).

<span id="enhanced-navigation-setup"></span>

For [enhanced navigation](/directives/navigate), mark your versioned entry
with [`x-interact:asset="reload"`](/directives/asset#reload-on-asset-changes)
or [set a navigation version](/configuration#navigation-compatibility).
The bundled script handles version tracking automatically.

<span id="prepare-the-plugin-checkout"></span>

Working on Interact itself? See the [contributing guide](/contributing).
