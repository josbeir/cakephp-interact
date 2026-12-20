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

Run this command from your CakePHP application’s root directory.

```sh
composer require josbeir/cakephp-interact
```

::: details Using the CakePHP 6.x development version?

If your app already runs CakePHP 6.x, use this command instead.

```sh
composer require josbeir/cakephp-interact:dev-cake6 --with-all-dependencies
```

:::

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

## Writing Alpine components in TypeScript? {#typescript-components}

If you use the bundled browser script, you can get completions for
`this.$server` without building Interact. After Composer runs, install the
component package from your application root.

```sh
npm install ./vendor/josbeir/cakephp-interact/dist
```

This installs the helper and Alpine’s type definitions. Keep the bundled
script enabled. In CI, run `composer install` before `npm ci` so npm can
find the local package. Try the [typed counter](/guide/alpine#typescript-components)
to see the helper in use.

If your app starts Alpine, skip this command. The full package below
provides the same helper under the same package name.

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

Working on Interact itself? See the [contributing guide](/contributing).
