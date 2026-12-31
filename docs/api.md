---
title: 'PHP API'
description: Find PHP declarations, lifecycle hooks, rendering, and application integration.
---

<span id="api-and-lifecycle"></span>
<span id="php-api-and-lifecycle"></span>
<span id="initial-render"></span>
<span id="update"></span>

# PHP API {#php-api-index}

Extend `Interact\Island` and import attributes from `Interact\Attribute`.
Use named arguments to change individual defaults, for example
`#[State(writable: true, url: 'q')]`.

<span id="pagination"></span>
<span id="upload-properties"></span>
<span id="binding-and-actions"></span>

## Attribute arguments {#declarations}

Choose an attribute to see examples and rules for combining its options.

| Attribute                                                                | Parameters and defaults                                                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`#[Prop]`](/guide/state#prop)<br>Mount input                            | `bool $reactive = false`                                                                                                                          |
| [`#[State]`](/guide/state#state)<br>Island data                          | `bool $writable = false`<br>`bool\|string $url = false`<br>`bool $history = false`<br>`bool $modelable = false`                                   |
| [`#[Action]`](/guide/actions#action)<br>Callable method                  | `bool $render = true`<br>`bool $stream = false`<br>`?string $on = null`                                                                           |
| [`#[Render]`](/guide/islands#render-options)<br>View and root tag        | `?string $template = null`<br>`?string $element = null`<br>`string $tag = 'div'`                                                                  |
| [`#[Pagination]`](/guide/pagination#pagination-options)<br>List settings | `array $settings = []`<br>`bool\|array $url = false`<br>`bool\|array $history = false`<br>`bool $editableLimit = false`<br>`array $defaults = []` |
| [`#[Upload]`](/guide/uploads#field-limits)<br>File input                 | `bool $multiple = false`<br>`int\|string\|null $maxFileSize = null`<br>`?int $maxFiles = null`                                                    |

Put `#[Render]` on the class and `#[Action]` on public methods. The other
attributes belong on public properties. For `#[Upload]`, a `null` limit
inherits the [application setting](/configuration#temporary-uploads).

<span id="mounting"></span>
<span id="lifecycle"></span>
<span id="validation-errors"></span>
<span id="nesting-and-events"></span>
<span id="streaming"></span>
<span id="realtime"></span>

## Hooks and helpers

| Task                        | API                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mount an island             | [`InteractHelper::render()`](/guide/islands#mount-options), [loading modes](/guide/lazy-loading), [child keys](/guide/nesting#keys)                                                              |
| Set up a request            | [`initialize()`](/guide/lifecycle#initialize), [`authorize()`](/guide/lifecycle#authorize), [`mount()`](/guide/lifecycle#mount)                                                                  |
| Respond to edits            | [`updated()`](/guide/lifecycle#updated), [model bindings](/directives/model)                                                                                                                     |
| Prepare HTML                | [`viewData()`](/guide/lifecycle#viewdata), [`render()`](/guide/islands#inline-rendering), [`ServerHelper`](/reference/server#php-expression-helper)                                              |
| Show field errors           | [`setErrors()`](/guide/forms#seterrors), [`errors()`](/guide/forms#errors), [nested messages](/guide/forms#custom-and-nested-errors)                                                             |
| Load one page of results    | [`paginate()`](/guide/pagination#configuration-and-state)                                                                                                                                        |
| Notify another island       | [`dispatch()`](/guide/events#dispatch), [`events()`](/guide/events#events)                                                                                                                       |
| Finish an action            | [`skipRender()`](/guide/actions#renderless-actions), [`redirect()`](/guide/redirects-and-downloads), [`downloadUrl()`](/guide/redirects-and-downloads#downloads)                                 |
| Stream partial results      | [`stream()`](/guide/streaming#stream), [`streamElement()`](/guide/streaming#streamelement), [`streamEvent()`](/guide/streaming#streamevent)                                                      |
| Receive and publish updates | [`subscriptions()`](/guide/realtime#send-a-notification-to-two-tabs), [`Subscription`](/guide/realtime#subscription-modes), [`PublisherInterface`](/guide/realtime#publish-events-text-and-html) |

## Table access

The base `Island` includes CakePHP's `LocatorAwareTrait`. Use the inherited
`fetchTable()` with the application's Table class:

```php
use App\Model\Table\ArticlesTable;

$articles = $this->fetchTable(ArticlesTable::class);
```

Assign typed Table properties in [`initialize()`](/guide/lifecycle#initialize)
when several hooks need them. A no-argument `fetchTable()` requires a configured
protected `$defaultTable` property. Keep domain queries in Table finders and
authorize protected resource access before querying.

`getTableLocator()` uses the application's native Table locator by default.
`setTableLocator($locator)` selects a locator for that island instance, including
in tests. Table and locator references stay on the server; they are excluded
from transported state and browser-callable actions.

## Request access

`getRequest()` returns the current CakePHP `ServerRequest`, including its session
and middleware attributes:

```php
$language = $this->getRequest()->getSession()->read('Config.language', 'en');
```

The runtime assigns the request before `initialize()` on every fresh instance,
including loading placeholders and subscription renewals. It stays outside
transported state. During an update, this is the Interact endpoint's request;
`getData()` contains the transport envelope. Read bound field values from island
state instead.

For manually constructed islands, use `setRequest($request)` before hooks that
access the request. `getRequest()` throws `LogicException` when none is assigned.

## Logging

Islands include CakePHP's `LogTrait`. Use `log()` with the application's existing
log configuration, levels, and scopes:

```php
$this->log('Article saved.', 'info', ['articleId' => $article->id]);
```

This helper is server-side only; it is not a browser-callable action.

<span id="testing"></span>

## Application integration

- [Authentication and authorization traits](/guide/authorization)
- [Custom views, helpers and container services](/reference/rendering)
- [Custom update endpoints](/security#custom-endpoints)
- [`IslandTestTrait` and assertions](/guide/testing)
