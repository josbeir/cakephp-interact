---
title: 'Properties'
description: Declare props, writable state, supported value types, and PHP-only view data.
---

<span id="state-and-input-binding"></span>

# Properties

Where should a value live? Start with who can change it.

| Value                                 | Use                                                          |
| ------------------------------------- | ------------------------------------------------------------ |
| A count changed by a PHP action       | `#[State]`                                                   |
| A title the user can edit             | `#[State(writable: true)]`                                   |
| A starting count supplied by the page | `#[Prop]`                                                    |
| A calculated value for the template   | `viewData()`                                                 |
| An open menu                          | [Alpine’s `x-data`](/guide/alpine#local-state-and-php-state) |

Import `State` and `Prop` from `Interact\Attribute`. The browser can read
both kinds of property, so keep secrets out of them.

## State {#state}

```php
#[State]
public int $count = 0;
```

An action can change the count, and Interact remembers it between requests.
Read it as `$this->count` in the island, `$count` in a template or
`$server.state.count` in Alpine.

<span id="bind-a-text-input"></span>
<span id="choose-when-to-send-edits"></span>

### Writable state

Allow the browser to edit a title by making the property writable.

```php
#[State(writable: true)]
public string $title = '';
```

::: code-group

```html [HTML]
<label for="title">Title</label>
<input id="title" name="title" type="text" x-interact:model="title" />
```

```php [FormHelper]
<?= $this->Form->control('title', [
    'label' => 'Title',
    'value' => $title,
    'x-interact:model' => 'title',
]) ?>
```

:::

Type a title and the browser holds your edit until the next action or sync.
Use [`x-interact:model.live`](/directives/model#update-timing) to send it
sooner. Saving the title still requires an explicit save in PHP.

<span id="pass-a-controller-value-explicitly"></span>

## Props {#prop}

Props are values supplied by the page. A prop stays available on later
requests, but a model binding can’t edit it. For example, an editor can
receive the ID of the article it should load.

```php
#[Prop]
public int $articleId;
```

[Check access to the article](/guide/authorization#protect-a-resource) on
every request, even though the ID came from your own page.

### Initial editable values

Copy the prop into state in `mount()`. This runs once. The
[counter with a starting value](/guide/islands#passing-initial-values)
shows why that matters. Copying the initial value on every request would
reset the count before every click.

<span id="compute-data-for-a-render"></span>

## viewData()

Use `viewData()` to calculate a value whenever PHP renders the island. For
example, give the template a character count for the current `$title`.

```php
/**
 * Count the characters in the current draft.
 *
 * @return array{characters: int}
 */
public function viewData(): array
{
    return ['characters' => mb_strlen($this->title)];
}
```

The template receives `$characters`. An inline renderer can read it with
`$view->get('characters')`. It stays out of `$server.state`. Choose names
distinct from props, state and `errors`.

Return entities and query results here too. Keep queries in Table finders and
call them from the island. See [FormHelper entity errors](/guide/forms#formhelper-entity-errors).

## Supported types

| PHP type                | Transported value                                |
| ----------------------- | ------------------------------------------------ |
| `string`                | String, including `''`                           |
| `int`                   | Safe integer, including `0`                      |
| `float`                 | Finite number within the numeric transport range |
| `bool`                  | `true` or `false`                                |
| Nullable supported type | Value or `null`                                  |
| `array`                 | Nested JSON-compatible values                    |

Declare concrete property types. Required props may be uninitialized until
mounting. Entities, queries, services, resources, and arbitrary objects cannot
be transported. Files use [`#[Upload]`](/guide/uploads).

Numbers must be between `-9007199254740991` and `9007199254740991`, inclusive,
to avoid silent integer rounding in the browser. This applies recursively to
state, props, action arguments, and event details, including integer-valued
floats. Use strings for larger identifiers, for example `'9007199254740993'`.

<span id="bind-other-native-controls"></span>

## Nested values

```php
/**
 * Editable address fields.
 *
 * @var array{address: array{city: string}}
 */
#[State(writable: true)]
public array $form = ['address' => ['city' => '']];
```

Bind nested values using dotted paths such as `form.address.city`. See
[nested input bindings](/directives/model#nested-values).

::: details What happens if I keep typing while PHP is working?
When a response arrives, newer local edits to named fields survive alongside
independent server changes in the same array draft. Conflicts on the same field
retain the newer local value, including explicit map-key removals.

Lists retain newer local edits as a whole when both sides change their existing
items or structure. Server-only appends are retained when the preceding items
still match the sent baseline and the local list length is unchanged. Interact
does not infer row identities after removals or reordering.
:::

### Other bindings

Use [reactive props](/guide/nesting#reactive-props) to pass changes down to
a child, [modelable state](/guide/nesting#modelable-child-inputs) to accept a
child’s edits or [URL state](/guide/url-state) to keep a filter across reloads.
