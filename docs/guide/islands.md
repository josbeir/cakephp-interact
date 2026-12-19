---
title: 'Islands'
description: Declare, mount, and render interactive PHP regions in CakePHP.
---

# Islands

An island is a part of a page that can update on its own. A PHP class
looks after its state, handles clicks and renders the HTML.

Take an article list. If all you need is the same byline under every
title, a CakePHP element will do nicely. If you’d like to edit a title
right there in the list and save it without disturbing the other rows,
that editor makes a good island.

We’ll use the [Quickstart counter](/getting-started) here so you can try
everything without setting up a database.

Looking for an option? Jump to [`InteractHelper::render()`](#mount-options)
or [`#[Render]`](#render-options).

## Declaring an island

Put the class in `src/Island/` and end its name with `Island`. Our
counter lives in `src/Island/CounterIsland.php` and its full class name
is `App\Island\CounterIsland`. Extend `Interact\Island` and declare the
[state](/guide/state) and [actions](/guide/actions) the browser can use.

## Mounting

In a CakePHP view, put this line wherever you’d like the counter to appear.

```php
<?= $this->Interact->render('Counter') ?>
```

Click **Add one** and Interact [creates a fresh instance](/guide/lifecycle#update)
of `CounterIsland`, restores the count and calls `increment()`. The page
controller and layout sit this one out.

### Passing initial values

Say you’d like one counter to start at five. You could change the default
value of `$count`, but then _every_ counter would start at five.

Instead, give the page a way to choose the starting value. Add a
[**prop**](/guide/state#prop) to `CounterIsland` and copy it into `$count`
in `mount()`.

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

`mount()` runs once. That’s why your first click takes you to six and your
second to seven. If you set the count back to five on every request,
you’d be stuck at six.

Pass the starting value explicitly, even if your controller already sets
an `$initial` variable. Each island has its own view variables.

### Repeated islands

Try putting two counters on the same page. Give each a stable `key` so Interact
can tell them apart.

```php
<?= $this->Interact->render('Counter', key: 'first') ?>
<?= $this->Interact->render('Counter', key: 'second') ?>
```

Click **Add one** on the first counter. The second stays put.
If both counters write to the URL, give each a distinct
[`urlPrefix`](/guide/url-state#independent-islands).

In a loop, use the record ID as the key. Sort a list of articles by title
and a different article may end up in the first row. You want any open
editor to follow its article.

## Inline rendering

Does a counter really need its own template file?

Probably not. For a few lines of markup, return the HTML right from
`render()`. Import `Interact\View\Helper\ServerHelper` at the top of the file.

```php
public function render(ServerHelper $server): string
{
    return <<<HTML
        <p aria-live="polite">Count: {$this->count}</p>
        <button
            type="button"
            @click="{$server->call('increment')}"
        >
            Add one
        </button>
        HTML;
}
```

The [PHP helper](/reference/server#php-expression-helper) escapes the
expression for the quoted `@click` attribute. For text someone typed,
use CakePHP’s `h()` as usual.

For example, if the button label comes from a user, import
`use function Cake\Core\h;` and escape the label before the heredoc.

```php
$label = h($this->label);
```

Now put `{$label}` where you see **Add one**.

Keep `render()` read-only. You can add [`TemplateView $view`](/reference/rendering#inline-view-data)
as a second parameter for helpers, elements and computed data. Interact
reserves `render()` as a public instance method, even when you inherit it.
You can’t mark it with `#[Action]`.

## Template convention

Once the markup starts getting in the way of your PHP, move it into a
regular CakePHP template. The state, action and mount call stay exactly
as they are.

Remove `render()` and the `ServerHelper` import from the
[Quickstart counter](/getting-started). Save the following as
`templates/island/counter.php`. This also works if your package doesn’t
include `ServerHelper`.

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

Notice the change from `$server->call('increment')` to `$server.call('increment')`.
You’re writing the Alpine expression directly in HTML now. If you need to
build one in PHP, use [`$this->Server`](/reference/server#php-expression-helper).
The template receives `$count` on each render.

::: details How does Interact find my template?
`Article/Editor` resolves to `App\Island\Article\EditorIsland` and
`templates/island/Article/editor.php`. `article/editor` resolves to the same
class. The helper also accepts a class reference such as `EditorIsland::class`.

<span id="plugin-templates-and-overrides"></span>

Use `Commerce.Article/Editor` for a loaded plugin. See
[Conventions](/guide/conventions) for names, plugin overrides and shared elements.
:::

## Render options

You can leave `#[Render]` off entirely for the counter above. Reach for
it when you want to use a different template, reuse an element or change
the tag around the island. Import `Interact\Attribute\Render` and put the
attribute on the class.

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

You can reuse a controller action template for a [page island](/guide/page-islands).
An embedded island needs its own content. If it used the template that
mounts it, it would keep mounting itself.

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
