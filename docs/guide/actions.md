---
title: 'Actions'
description: Declare callable PHP methods, pass arguments, and validate application operations.
---

<span id="actions-and-feedback"></span>

# Actions

An action is a PHP method the browser can call. In the
[Quickstart counter](/getting-started), the button calls `increment()`.

## Call an action {#action}

Import `Interact\Attribute\Action` and mark the public instance method
with `#[Action]`. Interact only exposes methods you mark.

```php
#[Action]
public function increment(): void
{
    $this->count++;
}
```

In a template, call it from an Alpine event handler.

```html
<button type="button" @click="$server.call('increment')">Add one</button>
```

PHP runs the method and renders the island again. In an inline `render()`
heredoc, write `@click="{$server->call('increment')}"` to generate the same
expression.

<span id="pass-an-argument"></span>

## Passing arguments

To add five at a time, pass a number after the action name.

```html
<button type="button" @click="$server.call('adjust', 5)">Add five</button>
```

Check the allowed amounts in PHP. Someone can call the action with a value
that never appeared on a button.

```php
#[Action]
public function adjust(int $amount): void
{
    if (!in_array($amount, [-1, 1, 5], true)) {
        throw new InvalidArgumentException('Choose -1, 1, or 5.');
    }

    $this->count = max(0, $this->count + $amount);
}
```

Import `InvalidArgumentException`. Arguments must be JSON-compatible and
match the PHP parameter types. If an argument identifies a record,
[authorize that record](/guide/authorization) inside the action.

<span id="show-progress-and-failures"></span>
<span id="show-feedback-for-one-action"></span>

## Show a loading message {#request-feedback}

`pending()` disables the button immediately. `loading()` waits 200 ms by
default, so a quick response won’t flash a message.

```html
<button
  type="button"
  @click="$server.call('increment')"
  :disabled="$server.pending('increment')"
>
  Add one
</button>
<span x-show="$server.loading('increment')" x-cloak>Updating…</span>
```

[`pending()` and `loading()`](/reference/server#pending) can also match
specific arguments, such as a row ID.

<span id="submit-a-draft"></span>

## Form submissions

Use [`x-interact:submit`](/directives/submit) to call an action from a form.
It captures current bound controls and protects against repeated submissions
while the request settles. The [article form](/demo#forms) includes
entity validation and saving.

<span id="synchronize-without-an-action"></span>

## Synchronization without an action

`$server.sync()` sends current edits and renders the island without invoking an
action. Its [API entry](/reference/server#sync) describes refresh behavior.

## Authorization and retries

`authorize()` runs on every update before application hooks, actions, and
rendering. Read the current identity from `IslandContext`; transported IDs do
not establish current access.

Actions queue in order within an island and are never automatically retried.
A failed connection can occur after an operation completed. See
[error handling](/guide/failures) before implementing recovery for persistent
operations.

Actions can also [redirect](/guide/redirects-and-downloads) or request a [download](/guide/redirects-and-downloads#downloads) through PHP helpers. The template still uses `$server.call()`.

## Listening for events

Use `#[Action(on: 'article-saved')]` to [listen for a browser event](/guide/events#action-listeners).
Interact matches event details to PHP parameters by name.

## Renderless actions {#renderless-actions}

If Alpine displays the count, PHP can send the new value and skip rendering
the HTML. Change the attribute on `increment()` and let `x-text` display it.

```php
#[Action(render: false)]
public function increment(): void
{
    $this->count++;
}
```

```html
<p x-text="$server.state.count"></p>
<button type="button" @click="$server.call('increment')">Add one</button>
```

The action still runs on the server. Interact returns state and events but
skips `viewData()`, rendering and DOM updates from PHP. Text printed by PHP
and child markup stay as they were until the next render. Existing children
stay interactive. See the [draft editor](/demo#renderless-actions) for a save
that leaves the form in place.

### Conditional rendering

Call `$this->skipRender()` inside an action to skip just this render.
For example, show a PHP summary only when the count reaches a multiple of ten.

```php
#[Action]
public function increment(): void
{
    $this->count++;
    if ($this->count % 10 !== 0) {
        $this->skipRender();
    }
}
```

`skipRender()` doesn’t end the method. Repeating the call is safe. Calling
it outside an action throws `LogicException`.

### Validation and request behavior

If validation fails, Interact renders the errors. It renders once more on
the next successful action to clear them.

| Request                                                                           | Rendering                                |
| --------------------------------------------------------------------------------- | ---------------------------------------- |
| Successful renderless action                                                      | Skip view data, template, and morph      |
| Current errors or previously rendered errors                                      | Render feedback or clear it              |
| Initial mount, lazy initialization, synchronization, uploads, history restoration | Render normally                          |
| Successful redirect                                                               | Navigate without rendering               |
| Successful download                                                               | Follow the action's rendering preference |

The usual authorization, queue, draft and submission protections still apply.
`$server.call()` still returns a `Promise<RequestResult>`.

## Streaming actions

`#[Action(stream: true)]` enables `stream()`, `streamElement()`, and
`streamEvent()` during execution. Call it through the same `$server.call()` API.
Combine it with `render: false` to retain incremental output without a final morph.
See [Streaming](/guide/streaming) for targets, completion, and deployment requirements.
