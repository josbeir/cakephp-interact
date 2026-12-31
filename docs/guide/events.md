---
title: 'Events'
description: Dispatch browser events from PHP and refresh parent, sibling, or matching islands.
---

# Events

`dispatch()` sends a browser event after a successful update. An editor can
tell a list to refresh without knowing which islands are on the page.

## dispatch()

In the [article editor](/guide/forms#edit-an-article-title), add the dispatch
call after a successful save. In the listing island, import
`Interact\Attribute\Action` and listen for the event.

::: code-group

```php [Editor]
$this->dispatch('article-saved', id: $this->articleId);
```

```php [Listing]
#[Action(on: 'article-saved')]
public function refreshArticles(): void
{
    // viewData() fetches the list again when the island renders.
}
```

:::

The event bubbles from the editor to the window. Each listener sends its own
action request, including listeners on the editor itself. Validation errors
suppress queued success events.

To handle the event in a template, use an [Alpine listener](#parent-listeners).

### Event details

Anyone can read the detail in `$event.detail` or fire the same event. Authorize
each record before using its ID.

Pass detail fields as named arguments:

```php
$this->dispatch(
    'article-saved',
    id: $this->articleId,
    title: $this->title,
);

// Application-supplied, string-keyed payload:
$this->dispatch('article-saved', ...$detail);
```

Names start with a lowercase letter and contain lowercase letters, digits,
`:`, or `-`. Details must be JSON-compatible values, including nested arrays.
Objects, resources, nonfinite numbers, unsafe keys, and positional payload values
are rejected.
The browser receives the same object, accessible as `$event.detail.id`.

## Action listeners

To use the event details in PHP, name the arguments after the fields you need.

```php
#[Action(on: 'article-saved')]
public function articleSaved(int $id, ?string $title = null): void
{
    // Load and authorize the article before using it.
}
```

Detail keys match parameter names regardless of their order. Extra keys are
ignored, omitted optional parameters use their PHP defaults, and missing required
parameters or invalid types fail normal action validation. A parameterless handler
can refresh an island without consuming the payload. Multiple methods may listen
for the same event; each receives its own queued request.

`on` accepts one literal event name or a [prop-based template](#dynamic-event-names) and combines with `render: false` or
`stream: true`. The action remains callable through `$server.call()` using its
normal positional arguments. Listener declarations need no template attributes.

Listeners receive ordinary PHP-dispatched, Alpine, and native browser events
that reach the window. Native propagation applies: `.stop` prevents delivery.
Pending lazy or manual islands begin listening after initialization; events that
arrive earlier are not buffered. Removing an island releases its listeners.

Event actions follow the same [request rules](/guide/actions) as button clicks.
Avoid dispatching the same event from its own listener. That would create a loop.

Streaming and realtime notifications keep their explicit
[`x-interact:on:event`](/directives/on) listeners. They do not automatically invoke
matching `Action(on: ...)` handlers.

## Dynamic event names

Use a declared prop to scope events to a record before sending a request. Inside
an island, import `Prop` and `Action` from `Interact\Attribute`:

```php
#[Prop(reactive: true)]
public int $articleId;

/**
 * Refresh only this article's display.
 */
#[Action(on: 'article-saved:{articleId}')]
public function refreshArticle(): void
{
}
```

The application supplies `articleId` through the mount call. An emitting island
with that prop dispatches the concrete name:

```php
$this->dispatch(
    "article-saved:{$this->articleId}",
    id: $this->articleId,
);
```

For `articleId: 42`, the listener receives `article-saved:42`. Other records do
not send a request. Multiple islands displaying article 42 each receive the
event. Use a generic name such as `article-saved` separately when a whole listing
should refresh.

Placeholders reference top-level `#[Prop]` properties with string or integer
types. Repeated or multiple placeholders are supported. State properties, nested
object/array paths, method calls, and wildcards are not supported. Values must be
initialized, nonnull strings or integers and produce a valid concrete event name;
strings are not escaped or evaluated as further placeholders. Colons and hyphens
are supported separators; dots are not allowed in event names.

Concrete names come from accepted server props. Unsent drafts do not change
listeners. A reactive parent prop update replaces the child's old names after
the child accepts it; rendered and renderless actions also publish accepted
listener changes. Initialization and cleanup follow the same action-listener
lifecycle. Event scope remains a routing filter: authorize the current record on
every receiving request.

The [dynamic-events demo](/demo#dynamic-events) shows a save reaching one card,
an unrelated card sending no request, and a preserved child switching its scope
without losing notes.

## Parent listeners

Inside the receiving parent's element:

```html
<section @article-saved.stop="$server.sync()">
  <!-- Nested article editors. -->
</section>
```

The parent refreshes. Matching keyed children retain their drafts. `.stop`
prevents the event from reaching ancestor or window listeners.

## Sibling listeners

Inside another island's element:

```html
<section @article-saved.window="$server.sync()">
  <!-- Article listing. -->
</section>
```

`.window` receives events that bubble to the window. The listener's `$server`
refers to the receiving island. Remove an earlier `.stop` when the event needs
to reach these listeners.

## Filtering events

For an island with an `articleId` prop:

```html
<section
  @article-saved.window="
    $event.detail.id === $server.state.articleId && $server.sync()
  "
>
  <!-- Content for one article. -->
</section>
```

| Listener                | Receives events from                                |
| ----------------------- | --------------------------------------------------- |
| `@article-saved`        | Its element and descendants                         |
| `@article-saved.stop`   | Its element and descendants, then stops propagation |
| `@article-saved.window` | Any event of that name reaching the window          |

Window listeners may also receive the emitting island's own event. Dispatch from
successful application actions, rather than render hooks, to avoid refresh loops.
Event details are coordination data; authorize and validate subsequent requests
on the server.

## Browser events

Use Alpine's `$dispatch` to emit browser events, for example
`$dispatch('article-saved', { id: 1 })`. Alpine listeners can update local UI or
call `$server` explicitly. Matching declared action listeners automatically queue
a PHP request. See [Alpine and Interact](/guide/alpine#events-and-request-feedback).
Interact request failures emit `interact:error`; see [error handling](/guide/failures).

## events()

`events(): array` returns queued event names and detail arrays for the current
response. These events are response effects rather than transported island state.
