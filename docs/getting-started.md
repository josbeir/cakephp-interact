---
title: Quickstart
description: Build a working counter with one PHP island class and a mount call in an existing CakePHP view.
---

<span id="build-an-interactive-region"></span>

<span id="your-first-island"></span>

# Quickstart

Let’s put a counter on a page you already have. Each click will run a PHP
method and update just the counter. In Interact, that little piece of the
page is called an **island**.

[Install Interact](/installation#install-in-your-application) first. You’ll
need `dev-main` to return HTML directly from the class. Alpine comes with it.

## Declare an island

1. Save the code in the **Island** tab as `src/Island/CounterIsland.php`.
2. Copy the line in the **Mount** tab into an existing template, such as
   `templates/Articles/index.php`, where you’d like the counter to appear.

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

Open the page and click **Add one**. You should see **Count: 0** change to
**Count: 1** without the page reloading.

Click a few more times, then reload the page. Back to zero.

How did the counter remember the number between clicks? Each click starts
a fresh PHP request. `#[State]` tells Interact to carry `$count` over to the
next one. Reloading the page gives you a new counter. We haven’t saved
anything to a database.

If the [button does nothing](/troubleshooting#the-page-renders-but-buttons-do-nothing),
check that the browser has loaded Interact.

## Follow a click

The `'Counter'` in your mount call is how Interact finds `CounterIsland`.
When you click the button, `@click` asks Interact to call `increment()`.
The `#[Action]` attribute makes that method available to the browser.

PHP adds one to `$count` and `render()` returns the updated HTML. In the
meantime, `$server->busy` keeps the button disabled.

We’re printing an integer here. If you try this with text someone typed,
escape it with `h()` before putting it in the HTML.

[See the full round trip](/how-it-works#from-interaction-to-html-update).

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
