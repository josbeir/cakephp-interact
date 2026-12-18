---
title: 'PHP API index'
description: Find PHP declarations, lifecycle hooks, rendering, and application integration.
---

<span id="api-and-lifecycle"></span>
<span id="php-api-and-lifecycle"></span>
<span id="initial-render"></span>
<span id="update"></span>

# PHP API index

Import island attributes from `Interact\Attribute`. The base class is
`Interact\Island`.

<span id="pagination"></span>
<span id="upload-properties"></span>
<span id="binding-and-actions"></span>

## Declarations

| Attribute                                    | Purpose                                                           |
| -------------------------------------------- | ----------------------------------------------------------------- |
| [`#[Prop]`](/guide/state#prop)               | Accept a value from the mounting view                             |
| [`#[State]`](/guide/state#state)             | Keep a value between requests, optionally let the browser edit it |
| [`#[Action]`](/guide/actions)                | Expose a PHP method to the browser                                |
| [`#[Render]`](/guide/islands#render-options) | Choose a template, element or root tag                            |
| [`#[Pagination]`](/guide/pagination)         | Hold a listing’s page and sort order in `PaginationState`         |
| [`#[Upload]`](/guide/uploads#upload)         | Receive one or more files                                         |

<span id="mounting"></span>
<span id="lifecycle"></span>
<span id="validation-errors"></span>
<span id="nesting-and-events"></span>
<span id="streaming"></span>
<span id="realtime"></span>

## Hooks and helpers

| Task                        | API                                                                                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mount an island             | [`InteractHelper::render()`](/guide/islands#mount-options), [loading modes](/guide/lazy-loading), [child keys](/guide/nesting#keys)                              |
| Set up a request            | [`initialize()`, `authorize()`, `mount()`](/guide/lifecycle)                                                                                                     |
| Respond to edits            | [`updated()`](/guide/lifecycle#updated), [model bindings](/directives/model)                                                                                     |
| Prepare HTML                | [`viewData()`, `render()`](/guide/lifecycle#viewdata), [`ServerHelper`](/reference/server#php-expression-helper)                                                 |
| Show field errors           | [`setErrors()`](/guide/forms#seterrors), [`errors()`](/guide/forms#errors), [nested messages](/guide/forms#custom-and-nested-errors)                             |
| Load one page of results    | [`paginate()`](/guide/pagination#configuration-and-state)                                                                                                        |
| Notify another island       | [`dispatch()`, `events()`](/guide/events)                                                                                                                        |
| Finish an action            | [`skipRender()`](/guide/actions#renderless-actions), [`redirect()`](/guide/redirects-and-downloads), [`downloadUrl()`](/guide/redirects-and-downloads#downloads) |
| Stream partial results      | [`stream()`, `streamElement()`, `streamEvent()`](/guide/streaming)                                                                                               |
| Receive and publish updates | [`subscriptions()`, `Subscription`, `PublisherInterface`](/guide/realtime)                                                                                       |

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
