---
title: Page islands
description: Reuse an existing controller action template as interactive page content while keeping its normal layout.
---

<span id="whole-page-islands"></span>

# Page islands

A page island updates the content of a controller action while keeping its
layout in place. Here the counter uses the existing `Counters/index` template.
You can also [return HTML inline](/guide/islands#inline-rendering).

## Select a native template

::: code-group

```php [Island]
<?php
declare(strict_types=1);

namespace App\Island;

use Interact\Attribute\Action;
use Interact\Attribute\Render;
use Interact\Attribute\State;
use Interact\Island;

/**
 * src/Island/CounterPageIsland.php
 *
 * Supplies the count and action for the page template.
 */
#[Render(template: 'Counters/index')]
class CounterPageIsland extends Island
{
    #[State]
    public int $count = 0;

    #[Action]
    public function increment(): void
    {
        $this->count++;
    }
}
```

```php [Controller]
<?php
declare(strict_types=1);

namespace App\Controller;

use Interact\View\IslandView;

/**
 * src/Controller/CountersController.php
 *
 * Selects the page island for the initial request and retains the normal layout.
 */
class CountersController extends AppController
{
    /**
     * Render the counter through its declared page template.
     */
    public function index(): void
    {
        $this->viewBuilder()
            ->setClassName(IslandView::class)
            ->setOption('interact', ['alias' => 'CounterPage', 'props' => []]);
    }
}
```

```php [Template]
<?php
declare(strict_types=1);

/**
 * templates/Counters/index.php
 *
 * @var int $count
 */
?>
<h1>Counter</h1>
<p aria-live="polite">Count: <?= (string)$count ?></p>
<button type="button" @click="$server.call('increment')" :disabled="$server.busy">
    Add one
</button>
<p role="alert" x-text="$server.error ? $server.error.message : ''"></p>
```

:::

Connect the action in your application's existing route scope:

```php [config/routes.php — inside the route scope]
$routes->get('/counter', ['controller' => 'Counters', 'action' => 'index'], 'counter:index');
```

Open `/counter`. The layout needs to output its `script` block as described in
[installation](/installation).

::: warning Avoid a recursive mount
The page template is already the island's content. Do not put
`$this->Interact->render('CounterPage')` inside `templates/Counters/index.php`.
For an embedded island, use an element or another template that does not mount itself.
:::

## Understand which requests run the controller

The initial GET runs `CountersController::index()`, mounts `CounterPage`, and
renders the surrounding layout. Pressing the button sends a request to the
update endpoint, invokes `increment()`, and replaces only the island's HTML.
The controller action and layout do not run again.

Supply all island variables through props, state, and `viewData()`. A variable
set only with `$this->set()` in the controller will not be available inside the
island. Pass needed initial values through the ViewBuilder's `interact.props`.

## Choose embedded or whole-page rendering

Use an [embedded island](/guide/islands) for a single region or for several
independent drafts. The rest of the page keeps using `AppView`.

Choose `IslandView` when one island owns the action’s content. Both approaches
use [`TemplateView`](/reference/rendering) to render the island itself.

## Routing and navigation

Whole-page rendering does not add client-side routing. Links navigate through
CakePHP normally; the update route handles island interactions. [URL-bound state](/guide/url-state) supports query parameters and browser history.

## Enhanced page visits

Use [x-interact:navigate](/directives/navigate) on links between ordinary CakePHP pages. Page islands mount fresh on each visit. Explicit [persistent layout regions](/directives/persist) can retain compatible embedded islands outside page-owned roots.
