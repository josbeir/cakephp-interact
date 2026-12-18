---
title: Quickstart
description: Build a working counter with one PHP island class and a mount call in an existing CakePHP view.
---

<span id="build-an-interactive-region"></span>

<span id="your-first-island"></span>

# Quickstart

An island is part of a CakePHP page that can update on its own. This counter
adds one each time you press a button.

[Install Interact](/installation#install-in-your-application) first. Use
`dev-main` for this inline example. The package includes Alpine.

## Declare an island

1. Save **Island** as `src/Island/CounterIsland.php`.
2. Copy **Mount** into an existing page, such as `templates/Articles/index.php`.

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

    #[Action]
    public function increment(): void
    {
        $this->count++;
    }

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

## Try the counter {#mount-it-in-an-existing-page}

The name `Counter` in the mount call tells Interact to load `CounterIsland`.

Open your page and click **Add one**. You should see **Count: 0** change to
**Count: 1** without the page reloading. Reload the page and the count starts
at zero again.

- `#[State]` keeps `$count` between clicks.
- `#[Action]` lets the button call `increment()` on the server.
- `render()` returns the HTML for the new count. The button stays disabled
  while the request runs.

When you interpolate user text into HTML, escape it with `h()` first.

[See what happens when you click the button](/how-it-works#from-interaction-to-html-update)
or [troubleshoot a button that does nothing](/troubleshooting#the-page-renders-but-buttons-do-nothing).

<span id="choose-your-next-step"></span>

::: details Variations on the counter

<span id="add-an-independent-counter"></span>

[Show two independent counters](/guide/islands#repeated-islands)

<span id="write-the-element"></span>
<span id="write-the-template"></span>
<span id="optional-separate-template"></span>

[Use a separate template](/guide/islands#template-convention)

<span id="application-owned-alpine"></span>

[Use your existing Alpine installation](/installation#application-owned-alpine)

<span id="reuse-an-action-template"></span>

[Use the island for a whole page](/guide/page-islands)

:::
