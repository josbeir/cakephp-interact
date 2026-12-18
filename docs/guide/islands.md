---
title: 'Islands'
description: Declare, mount, and render interactive PHP regions in CakePHP.
---

# Islands

An island is a PHP class that renders part of a page and handles its updates.
The [Quickstart counter](/getting-started) is a complete example.

For a specific argument, see [`InteractHelper::render()` mount options](#mount-options)
or [`#[Render]` template and element options](#render-options).

## Declaring an island

Put the class in `src/Island/` and end its name with `Island`. For example,
`src/Island/CounterIsland.php` contains `App\Island\CounterIsland`. Extend
`Interact\Island` and declare the state and actions the browser can use.

## Mounting

Place this line in the CakePHP view where you want the counter.

```php
<?= $this->Interact->render('Counter') ?>
```

The helper creates a new counter and returns its HTML. On later clicks
Interact restores the count and calls the action. The controller and page
layout only run for the initial page request.

### Passing initial values

To start at a particular count, add a prop to `CounterIsland` and copy it
into the existing `$count` property when the island first appears.

::: code-group

```php [Island]
use Interact\Attribute\Prop;

// Inside CounterIsland
#[Prop]
public int $initial = 0;

public function mount(): void
{
    $this->count = $this->initial;
}
```

```php [Mount]
<?= $this->Interact->render('Counter', props: ['initial' => 5]) ?>
```

:::

Pass values explicitly. Each island has its own view variables, even when
the page already has a variable with the same name.

### Repeated islands

Give each counter its own stable key. Click the first button and only the
first count changes.

```php
<?= $this->Interact->render('Counter', key: 'first') ?>
<?= $this->Interact->render('Counter', key: 'second') ?>
```

In a loop, use a record ID that stays with the item when you reorder the list.
If both counters write to the URL, give each a distinct
[`urlPrefix`](/guide/url-state#independent-islands).

## Inline rendering

For a few lines of markup, return HTML directly from the class.
Import `Interact\View\Helper\ServerHelper` at the top of the file.

```php
public function render(ServerHelper $server): string
{
    return <<<HTML
        <p aria-live="polite">Count: {$this->count}</p>
        <button type="button" @click="{$server->call('increment')}">Add one</button>
        HTML;
}
```

The [PHP helper](/reference/server#php-expression-helper) escapes its output
for quoted HTML attributes. Escape user text yourself. For example, import
`use function Cake\Core\h;`, assign `$label = h($this->label);` and put
`{$label}` in the HTML.

Keep `render()` read-only. Interact reserves this public instance method,
including inherited versions. It cannot be an `#[Action]`. You can add
[`TemplateView $view`](/reference/rendering#inline-view-data) as a second
parameter to access elements, helpers and computed data.

## Template convention

Use a separate template when the markup grows or your package doesn’t
include `ServerHelper`. In the [Quickstart counter](/getting-started), leave out `render()`
and the `ServerHelper` import. Keep the state, action and mount call.

Save this as `templates/island/counter.php`.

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

In plain HTML, `$server` belongs to Alpine. To build an expression in PHP,
use `$this->Server`. The template receives `$count` on each render.

::: details How does Interact find my template?
`Article/Editor` resolves to `App\Island\Article\EditorIsland` and
`templates/island/Article/editor.php`. `article/editor` resolves to the same
class. The helper also accepts a class reference such as `EditorIsland::class`.

<span id="plugin-templates-and-overrides"></span>

Use `Commerce.Article/Editor` for a loaded plugin. See
[Conventions](/guide/conventions) for names, plugin overrides and shared elements.
:::

## Render options

Use optional `#[Render]` from `Interact\Attribute` to select another template,
reuse an element, or change the generated root tag:

```php
#[Render(template: 'Articles/edit', tag: 'section')]
```

| Argument   | Default | Description                                                      |
| ---------- | ------- | ---------------------------------------------------------------- |
| `template` | `null`  | Inferred unless an element or inline method supplies the content |
| `element`  | `null`  | Native CakePHP element                                           |
| `tag`      | `'div'` | Generated root element                                           |

Declare at most one of `template` and `element`. Allowed root tags are `div`,
`section`, `article`, `aside`, `main`, `nav`, `header`, `footer`, and `fieldset`.
Props, state, uploads, and actions retain their explicit declaration attributes.

An inline island can use `#[Render(tag: 'section')]`. Choosing a template or
element as well as defining `render()` is an error.

### Templates and page islands

To reuse an entire controller action template, follow [Page islands](/guide/page-islands).
An embedded island must use different content from the template that mounts it.

## Mount options

| Argument      | Default       | Description                                                           |
| ------------- | ------------- | --------------------------------------------------------------------- |
| `alias`       | Required      | CakePHP-style island name or island class reference                   |
| `props`       | `[]`          | Values declared with `#[Prop]`                                        |
| `key`         | Resolved name | Stable identity among siblings                                        |
| `urlPrefix`   | `null`        | Prefix for this instance's URL parameters                             |
| `loading`     | `'eager'`     | Eager rendering, lazy visibility, deferred startup, or manual loading |
| `placeholder` | `null`        | Custom placeholder element for a deferred mount                       |
| `model`       | `null`        | Parent writable path or named mappings for modelable child values     |

### Defer an embedded island

Use `loading: 'lazy'` to wait until the island is visible. See
[Lazy loading](/guide/lazy-loading) for placeholders and manual loading,
and [Nested islands](/guide/nesting) for child inputs.

### Helper options

Set [helper defaults](/configuration#existing-helper-options) for assets,
scope, the update endpoint and document metadata.

<span id="table-access"></span>
<span id="request-access"></span>
<span id="logging"></span>

### CakePHP services

Islands can [load a Table](/api#table-access), [read the current request](/api#request-access)
and [write to the application log](/api#logging).
