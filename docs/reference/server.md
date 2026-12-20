---
title: '$server'
description: Look up island state, actions, synchronization, activity, errors, and transfer controls.
---

<span id="member-reference"></span>

# $server

`$server` gives Alpine expressions and JavaScript access to an island's state
and actions. It resolves to the nearest containing island.

Use `@click="$server.call('save')"` to run a PHP action.
[`ServerHelper`](#php-expression-helper) can generate the same expression in PHP.

| Member                              | Description                                |
| ----------------------------------- | ------------------------------------------ |
| [`state`](#state)                   | Props and state, including local edits     |
| [`call()`](#call)                   | Call a declared PHP action                 |
| [`sync()`](#sync)                   | Send edits and render without an action    |
| [`pending()`](#pending)             | Match queued or active work                |
| [`loading()`](#loading)             | Show delayed feedback                      |
| [`busy`](#busy)                     | A request is running                       |
| [`dirty`](#dirty)                   | Edits or files await sync                  |
| [`errors`](#errors)                 | Field validation messages                  |
| [`error`](#error)                   | Current request failure or `null`          |
| [`paused`](#paused)                 | Updates paused after a failure             |
| [`exportDraft()`](#exportdraft)     | Export writable values as JSON             |
| [`receiveStream()`](#receivestream) | Show a custom stream message               |
| [`uploads`](#uploads)               | Per-field file progress and controls       |
| [`realtime`](#realtime)             | Subscription status and deferred refreshes |

<span id="state-and-scope"></span>

## state

```html
<p x-text="'Count: ' + $server.state.count"></p>
```

For `#[State] public int $count`, PHP sees `$count` and JavaScript sees
`$server.state.count`. Props are available the same way. Only writable state can
receive browser edits. Entities and `viewData()` are not included.

Use [`x-interact:model`](/directives/model) for inputs. Local edits appear in
`state` immediately; PHP-rendered text changes on the next rendering response.

<span id="read-data-and-call-an-action"></span>
<span id="call-php-actions-with-arguments"></span>

## call()

```html
<button type="button" @click="$server.call('adjust', 5)">Add five</button>
```

`call(action, ...args): Promise<RequestResult>` queues a declared `#[Action]`
method with JSON-compatible arguments. PHP validates types and application rules.
See [Actions](/guide/actions) for the corresponding `adjust()` implementation.
[Renderless actions](/guide/actions#renderless-actions) use this same method and
result contract; their accepted state updates do not morph the view.

<span id="synchronize-or-refresh"></span>

PHP actions can request [redirects](/guide/redirects-and-downloads) and [downloads](/guide/redirects-and-downloads#downloads). No additional bridge methods are needed. A successful download action result means the download was requested, not that its transfer completed.

## sync()

```html
<button type="button" @click="$server.sync()" :disabled="$server.busy">
  Refresh
</button>
```

`sync(): Promise<RequestResult>` sends current writable edits and renders the
island without invoking an action. Fresh `viewData()` can query new data. It does
not rerun the controller or `mount()`, or automatically save a record.
Declared [URL bindings](/guide/url-state) publish accepted values automatically.

Actions queue in order; pending synchronization coalesces. Each island processes
one request at a time. [Events](/guide/events) can trigger another island's
refresh; [`x-interact:poll`](/directives/poll) schedules periodic refreshes.

<span id="show-queued-and-executing-work"></span>

## $server.pending() {#pending}

`$server.pending()` is true while a request is queued or running. Pass
an action name to check just that action.

### Disable a button while saving

Bind `:disabled` to `$server.pending('save')`. The button becomes available
again when the last matching request finishes.

::: code-group

```html [HTML]
<button
  type="button"
  @click="$server.call('save')"
  :disabled="$server.pending('save')"
>
  Save
</button>
```

```php [FormHelper]
<?= $this->Form->button('Save', [
    'type' => 'button',
    '@click' => '$server.call("save")',
    ':disabled' => '$server.pending("save")',
]) ?>
```

:::

For a submit button, [`x-interact:submit`](/directives/submit#submission-protection)
already prevents double submission. For a delayed progress message, use
[`$server.loading()`](#loading).

### Match a request

| Query                                       | Matches                                          |
| ------------------------------------------- | ------------------------------------------------ |
| `pending()`                                 | All accepted requests, including transfers       |
| `pending('save')`                           | Any invocation of `save`                         |
| `pending('remove', 42)`                     | `remove` with the complete argument tuple `[42]` |
| `pending(null)`                             | Synchronization requests                         |
| `pending({ action: 'remove', args: [42] })` | Equivalent object selector                       |

Omitting `action` matches all requests; `null` matches synchronization. Argument
filters require a named action and its complete argument tuple. Scalar types are
preserved, so `42` and `'42'` differ. Object key order is ignored. Unsent model
debounce timers do not count.

## $server.loading() {#loading}

```html
<span role="status" x-show="$server.loading('save')" x-cloak>Saving…</span>
```

`loading()` accepts the same targets as `pending()`, with the [configured loading delay](/configuration#javascript-configuration), initially 200 ms.
The object form can set a delay from 0 to 60,000 whole milliseconds:

```html
<span
  role="status"
  x-show="$server.loading({ action: 'remove', args: [42], delay: 500 })"
  x-cloak
  >Removing…</span
>
```

The delay controls presentation only. It includes continuously matching queued
and executing work; overlapping matching requests keep the indicator visible.
Equivalent queries share timers. Resources are released when matching work ends
or the island disappears. Add `[x-cloak] { display: none !important; }` to the
stylesheet when using `x-cloak`.

## busy

`busy` is true while a request executes. It excludes queued work and drives the
island root's `aria-busy`. Form submission protection also covers queueing time.

<span id="show-unsynchronized-drafts"></span>

## dirty

`dirty` is true for unsynchronized edits, unfinished transfers, and failed file
selections. It does not describe whether database changes were saved. Accepted
state and staged files can still be unsaved application data.

<span id="validation-feedback-and-request-failures"></span>

## errors

`errors` maps fields to message lists. PHP supplies these through
[`setErrors()`](/guide/forms#seterrors). A renderable HTTP 422 updates field
feedback without pausing the island. FormHelper can read the entity's original
validation errors separately.

Errors supplied during `mount()` are available immediately, including on the
first eager render. Deferred islands receive their initial feedback when loading
finishes. A subsequent successful request replaces that feedback normally.

```html
<ul role="alert">
  <template
    x-for="(message, index) in ($server.errors.title || [])"
    :key="index"
  >
    <li x-text="message"></li>
  </template>
</ul>
```

## error

```html
<p role="alert" x-text="$server.error ? $server.error.message : ''"></p>
```

`error` is `null` or `{ code, message, status, recovery }`. See
[Error handling](/guide/failures) for failure categories and recovery. Ordinary
handlers do not need `.catch()` markup.

## paused

`paused` is true after a request failure pauses automatic updates. Local editing
continues. Explicit recovery depends on the failure's `recovery` value; failed
actions are never automatically retried.

<span id="export-the-current-writable-draft"></span>

## exportDraft()

`exportDraft(): string` returns formatted JSON for all current writable values,
including synchronized values. It excludes props, server-owned state, files and
upload references, snapshots, and runtime metadata. It does not persist data.

For a user-controlled copy field:

::: code-group

```html [HTML]
<label for="draft-export">Copy draft</label>
<textarea id="draft-export" readonly :value="$server.exportDraft()"></textarea>
```

```php [FormHelper]
<?= $this->Form->control('draftExport', [
    'type' => 'textarea',
    'label' => 'Copy draft',
    'readonly' => true,
    ':value' => '$server.exportDraft()',
]) ?>
```

:::

Writable data may be sensitive. Offer copying intentionally; see
[recovery](/guide/failures#recovery).

<span id="file-transfer-feedback-and-controls"></span>

## uploads

For a declared upload property named `document`:

```html
<progress
  max="100"
  aria-label="Upload progress"
  x-show="$server.uploads.document.pending"
  :value="$server.uploads.document.progress"
></progress>
<button type="button" @click="$server.uploads.document.cancel()">
  Cancel transfer
</button>
```

Each field exposes `pending`, `progress`, `files`, `cancel(id?)`, `remove(id?)`,
and `retry(id?)`. Progress is 0–100 or `null`. File items expose `id`, `name`,
`size`, `status`, and `progress`. Status is `queued`, `uploading`, `ready`, or
`failed`. Omit an ID to target the field's applicable items.

Cancellation does not guarantee PHP stopped processing. Retry transfers files;
it never replays a failed save. Accepted files are PHP uploaded-file objects.
See [File uploads](/guide/uploads) for staging behavior and limits.

<span id="inspect-an-outcome-in-javascript"></span>

## Request results

`call()` and `sync()` return `{ ok: true }` after an accepted response (render or navigation), or
`{ ok: false, error }` after a request failure. An accepted HTTP 422 can contain
validation errors, so `ok` does not prove a save succeeded.

Inside a registered Alpine method:

```js
async save() {
  const result = await this.$server.call('save');
  if (!result.ok) console.log(result.error.code);
}
```

Use `this.$server` in JavaScript methods and `$server` in template expressions.
See [Alpine registration](/guide/alpine#custom-javascript). Removed islands settle
waiting requests with `cancelled` and do not emit new error UI. Aborting fetch
does not cancel server execution.

## Before a deferred mount

For a [pending island](/guide/lazy-loading), `sync()` initializes its content. Request feedback works normally; state and uploads remain empty until loading succeeds. Actions, model bindings, and polling require loaded content. Repeated initialization triggers share one request.

## receiveStream()

`receiveStream(message: unknown): void` validates and displays a normalized
[stream message](/guide/streaming#custom-receiving-adapters) from an
application-owned transport adapter. It does not start a connection or request.

```ts
server.receiveStream({
  version: 1,
  id: islandId,
  type: 'target',
  to: 'answer',
  content: 'Next result',
  replace: false,
  html: false,
});
```

`id` must match the receiving island's `data-interact-id`. Target messages require
`to`, `content`, `replace`, and `html`; event messages require `type: 'event'`,
`name`, and JSON-compatible record `detail`. Both include `version: 1` and `id`.
The npm package exports `StreamMessage` for these shapes.

Targets obey [`x-interact:stream`](/directives/stream) ownership and mode checks.
Unknown or invalid messages throw. Calls after disposal are ignored. This method
accepts provisional display messages; normal requests exclusively own signed state
and terminal results. Applications own subscription authorization and cleanup.

## realtime

`$server.realtime` exposes managed subscription feedback without provider credentials:

| Member   | Meaning                                                           |
| -------- | ----------------------------------------------------------------- |
| `status` | `disabled`, `connecting`, `connected`, `reconnecting`, or `error` |
| `stale`  | A matching change is waiting for an authoritative render          |
| `error`  | Safe connection/subscription feedback, or `null`                  |

Connection failures do not pause ordinary island actions. Automatic refresh requests
retain normal request feedback and failure handling. See [realtime subscriptions](/guide/realtime).

## ServerHelper in PHP templates {#php-expression-helper}

Use `$this->Server` in island templates and elements to generate Alpine expressions.
[Inline rendering](/guide/islands#inline-rendering) receives the same
`Interact\View\Helper\ServerHelper` as its first argument. The helper builds a
string. The browser evaluates it when Alpine runs the directive.

These examples assume an integer `$id` and a declared `remove(int $id)` action.

::: code-group

```php [HTML]
<button
    type="button"
    @click="<?= $this->Server->call('remove', $id) ?>"
    :disabled="<?= $this->Server->pending('remove', $id) ?>"
>Remove</button>
```

```php [FormHelper]
<?php $expressions = $this->Server->raw(); ?>
<?= $this->Form->button('Remove', [
    'type' => 'button',
    '@click' => $expressions->call('remove', $id),
    ':disabled' => $expressions->pending('remove', $id),
]) ?>
```

:::

The default output is escaped for a quoted HTML attribute. `raw()` returns a
copy for helpers that escape attribute values themselves. Keep using `h()` for
ordinary text. Pass PHP values directly to `call()` as positional arguments.
Strings are literal data, including strings such as `'$event.target.value'`.
Write dynamic browser expressions directly in Alpine.

- `call('remove', $id)` and `sync()` generate the corresponding bridge calls.
  The server checks action declarations and permissions on the request.
- `pending()` matches any work. `pending(null)` matches synchronization only.
  `loading()` supports the same selectors and a delay, for example
  `loading(['action' => 'remove', 'args' => [$id], 'delay' => 300])`.
- `busy`, `dirty`, `paused`, `state`, `errors` and `error` are read-only expression
  strings. For example, `x-text="{$server->state}.title"` in a PHP heredoc reads
  the browser's current title.

`Server` is a [configurable view helper](/reference/rendering#custom-server-helper).
Template variables such as `$server` remain available for application data.
