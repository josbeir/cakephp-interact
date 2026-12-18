---
title: Quickstart
description: Build a working counter with one PHP island class and a mount call in an existing CakePHP view.
---

<!-- #region quickstart -->

<span id="build-an-interactive-region"></span>

<span id="your-first-island"></span>

# Quickstart

Build a counter that updates without reloading the page. Put its state, action
and HTML in one PHP class, then mount it in an existing CakePHP view.

Complete [installation](/installation) first. Load the plugin and helper, serve
the included browser runtime, output the layout's script block and keep CSRF
middleware enabled. The runtime includes Alpine.

## Declare an island

Create `src/Island/CounterIsland.php` and add the **Mount** line to an existing
page template, such as `templates/Articles/index.php`.

::: code-group

```php [Island]
<?php
declare(strict_types=1);

namespace App\Island;

use Interact\Attribute\Action;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

/**
 * Counts clicks for one mount on the page.
 */
class CounterIsland extends Island
{
    #[State]
    public int $count = 0;

    /**
     * Add one to this counter.
     */
    #[Action]
    public function increment(): void
    {
        $this->count++;
    }

    /**
     * Show the current count and disable the button during an update.
     */
    public function render(ServerHelper $server): string
    {
        return <<<HTML
            <p aria-live="polite">Count: {$this->count}</p>
            <button
                type="button"
                @click="{$server->call('increment')}"
                :disabled="{$server->busy}"
            >
                Add one
            </button>
            HTML;
    }
}
```

```php [Mount]
<?= $this->Interact->render('Counter') ?>
```

:::

## Mount it in an existing page

The mount call resolves `Counter` to `App\Island\CounterIsland`. Interact calls
`render()` to produce the initial HTML. No separate island template is required.

Open the page. You should see **Count: 0**. Press **Add one** and the count
changes to **1**. The surrounding page stays in place. If the count does not
change, follow the [troubleshooting checks](/troubleshooting).

- `#[State]` keeps `$count` between requests. The browser cannot assign it directly.
- `#[Action]` lets the browser call `increment()`. PHP changes the count.
- `render()` returns the updated HTML. The [PHP helper](/reference/server#php-expression-helper)
  turns `{$server->call('increment')}` into an Alpine expression. Clicking the
  button sends the request. `:disabled` keeps the button disabled while it runs.

The count is an integer. When you add text from a user, escape it with `h()`
before interpolating it. See [inline rendering](/guide/islands#inline-rendering).

## Add an independent counter

Replace the single mount with two calls that use distinct keys.

```php
<?= $this->Interact->render('Counter', key: 'first') ?>
<?= $this->Interact->render('Counter', key: 'second') ?>
```

Each counter starts at zero and updates independently. Reloading the page
resets both counts because this example saves nothing to a database.

<span id="write-the-element"></span>
<span id="write-the-template"></span>

## Optional separate template

If you prefer a separate file, remove `render()` and the `ServerHelper` import
from `CounterIsland`. Put the markup in `templates/island/counter.php`.
Keep the same mount call.

```php
<?php
declare(strict_types=1);

/** @var int $count */
?>
<p aria-live="polite">Count: <?= (string)$count ?></p>
<button type="button" @click="$server.call('increment')" :disabled="$server.busy">
    Add one
</button>
<p role="alert" x-text="$server.error ? $server.error.message : ''"></p>
```

The template receives `$count` on each render. Here `$server` is part of the
Alpine expression in plain HTML. The last line displays request errors.
See [Conventions](/guide/conventions) for template paths and
[Alpine and Interact](/guide/alpine) to add local state and transitions.

## Choose your next step

| Task                                                   | Guide                                 |
| ------------------------------------------------------ | ------------------------------------- |
| Look up a directive                                    | [HTML directives](/directives/)       |
| Look up a JavaScript bridge member                     | [$server](/reference/server)          |
| Bind an input or pass an initial value                 | [Properties](/guide/state)            |
| Read PHP data from Alpine or a JavaScript file         | [Alpine and `$server`](/guide/alpine) |
| Call an action with arguments or show loading feedback | [Actions](/guide/actions)             |
| Upload and validate files                              | [File uploads](/guide/uploads)        |
| Filter a larger model-backed listing                   | [Search and pagination](/demo#search) |
| Validate and save an editable record                   | [Article form](/demo#forms)           |
| Reuse a controller action's template                   | [Page islands](/guide/page-islands)   |

## Application-owned Alpine

If your app already starts Alpine, disable the helper's standalone script and
register Interact with that instance. Follow the
[application-owned Alpine setup](/installation#application-owned-alpine).

## Reuse an action template

An island can own the content of an action template while its normal layout
stays in place. Follow [whole-page islands](/guide/page-islands) for the
cooperating island, controller, and template.

<!-- #endregion quickstart -->
