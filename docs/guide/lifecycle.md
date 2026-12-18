---
title: 'Lifecycle'
description: Look up island hooks and initial-render and update order.
---

# Lifecycle

Interact creates a fresh island on each request. It restores props and
state between requests. Protected properties and services belong to the
current request.

## Initial render

1. Interact constructs the island, assigns the request and calls `initialize()`.
2. It sets props and reads any URL values.
3. `authorize()` checks access. If allowed, `mount()` sets initial values.
4. `viewData()` prepares any extra data. Interact renders the template, element
   or inline HTML.

## Update

1. Interact verifies the signed state, session, scope and expiry.
2. It constructs and initializes a fresh instance, then restores its properties.
3. It verifies parent inputs, applies edits and checks action argument types.
4. `authorize()` checks access with the new values in place.
5. `updated()` receives the changes. The requested action runs next.
6. Unless the action skips rendering or redirects, Interact calls `viewData()`
   and renders the island again.

The page controller, layout and `mount()` don’t run again.

## initialize()

Use `initialize()` for setup you need on every request. For example, import
`App\Model\Table\ArticlesTable` and keep a Table on the island.

```php
protected ArticlesTable $articles;

public function initialize(): void
{
    $this->articles = $this->fetchTable(ArticlesTable::class);
}
```

The [request](/api#request-access), injected services and default pagination
settings are available. Props and saved state arrive later. If your application
base class also sets things up here, call `parent::initialize()`.

Even a denied request runs `initialize()`. Check access before loading
protected data for display. Only use this hook for setup, never as an action.

## authorize()

```php
public function authorize(IslandContext $context): void
```

Override this hook for current resource access checks on both mounts and updates.
Import `Interact\IslandContext`. The request is available as `$context->request`.
Throw the application's appropriate HTTP exception when access is denied.
Public islands can use the default implementation. Action arguments referring
to other resources need authorization in the action too.

For applications using CakePHP Authorization, the optional
[`AuthorizationTrait`](/guide/authorization) provides policy checks and scopes
inside this hook and declared actions.

## mount()

```php
public function mount(): void
```

Initialize state from props or load initial editable values. This hook runs on
the first render only, so it does not replace a draft on later updates.

## updated()

Use `updated()` to react to edits before an action runs. For example, clear
the city when the country changes. Import `Interact\UpdatedPaths` and
declare `country` and `cityId` as writable state. Allow `null` for `cityId`.

```php
public function updated(UpdatedPaths $paths): void
{
    if ($paths->has('country')) {
        $this->cityId = null;
    }
}
```

`UpdatedPaths` is immutable. It includes changed writable paths and
reactive props. A newly staged upload reports the top-level field.
[Browser history](/guide/url-state#browser-history) restores all bound paths,
including values that stayed the same.

| Member                         | Behavior                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `has('data.country')`          | Checks for an exact reported path.                                           |
| `hasAny('search', 'category')` | Checks whether any supplied path was reported. No arguments returns `false`. |
| `toArray()`                    | Returns the reported paths as a `list<string>`.                              |
| `foreach ($paths as $path)`    | Iterates over the paths in their reported order.                             |

Matching is case-sensitive. `has('data')` and `has('data.*')` do not match
`data.country`; parent paths and wildcards are not expanded.

::: details Which path changes when a form sends an entire array?
Changing just the country in `data` reports `data.country`, even if the
browser sent the full array. Reordering map keys alone has no effect.
For lists of equal length you get the changed positions. A change of list
length, a container replaced by a scalar, or a key that can’t be written
as a dotted path reports the containing path.
:::

## viewData()

```php
public function viewData(): array
```

Return PHP-only template variables for the current render. The
[Properties page](/guide/state#viewdata) documents value visibility and naming.

[Pagination](/guide/pagination) can adjust the page number in `viewData()`.
Interact exports state afterward so the template and snapshot agree.

## render()

An [inline island](/guide/islands#inline-rendering) returns its HTML from
`render()` after `viewData()` and state export. Changing props, state, uploads,
errors or events here can make the HTML disagree with the signed response.
Interact rejects those changes. Actions that skip view work skip both methods.

## Rendering and disposal

The browser keeps newer drafts, focus and local Alpine state when it
[updates the HTML](/reference/browser). Removing an island releases its
listeners and timers.

A [renderless action](/guide/actions#renderless-actions) can return state
and events without HTML. Validation still renders the errors and the next
successful action clears them. A redirect skips rendering. A download can
accompany either kind of response.

## Deferred initialization

[Lazy loading](/guide/lazy-loading) runs `initialize()` and `authorize()`
before showing the placeholder. The island’s `mount()` and render wait
until the browser asks for the content. That request starts with a fresh
instance and calls both hooks again.
