---
title: 'Actions'
description: Declare callable PHP methods, pass arguments, and validate application operations.
---

<span id="actions-and-feedback"></span>

# Actions

An action is a PHP method you let the browser call. In the
[Quickstart counter](/getting-started), that’s `increment()`. In an
article editor, it might be `save()` or `publish()`.

## Call an action {#action}

You choose which methods the browser can call. Import
`Interact\Attribute\Action` and add `#[Action]` to a public instance method.
Other public methods stay out of reach.

```php
#[Action]
public function increment(): void
{
    $this->count++;
}
```

In a CakePHP template, use Alpine’s `@click` to call the action.

```html
<button type="button" @click="$server.call('increment')">Add one</button>
```

Click **Add one** and PHP runs `increment()`. Interact renders the island
again so you see the new count.

Writing HTML inside `render()`? Use `@click="{$server->call('increment')}"`
in the heredoc. The [PHP helper](/reference/server#php-expression-helper)
writes the same Alpine expression for you.

<span id="pass-an-argument"></span>

## Passing arguments

Clicking **Add one** gets old pretty quickly. Let’s add a second button
that passes an amount to `adjust()`.

```html
<button type="button" @click="$server.call('adjust', 5)">Add five</button>
```

The button sends `5`. Someone can just as easily send `500`. Both are valid
integers, so check the allowed amounts in the action itself.

Import `InvalidArgumentException` for this example.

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

Arguments must be JSON-compatible and match the PHP parameter types.
If you accept an article ID, [check the caller’s permission](/guide/authorization)
to edit **that article** inside the action. They can change the ID too.

<span id="show-progress-and-failures"></span>
<span id="show-feedback-for-one-action"></span>

## Show a loading message {#request-feedback}

You’ll want to disable the button as soon as someone clicks it. A loading
message can wait a moment. Otherwise, even the quickest response comes
with a flash of “Updating…”.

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

`pending()` is true straight away. `loading()` waits 200 ms by default.
If the request finishes sooner, the message never appears.

Have a **Save** button on every row? [Pass the row ID to both methods](/reference/server#pending)
to show feedback for just the one you clicked.

<span id="submit-a-draft"></span>

## Form submissions

Put [`x-interact:submit`](/directives/submit) on the form so pressing Enter
to submit works too. Interact sends the latest values from bound controls
and guards against a second submission while the first is in progress.

The [article form](/demo#forms) shows where CakePHP validates and saves the entity.

<span id="synchronize-without-an-action"></span>

## Synchronization without an action

A preview is a good reason to send a draft to PHP before you’re ready to
save it. [`$server.sync()`](/reference/server#sync) sends the current edits
and renders the island again. It won’t call your `save()` action.

## Authorization and retries

Someone who could edit an article when they opened the page might have
lost access by the time they click **Save**. Use [`authorize()`](/guide/authorization)
to check the current user’s access on every update. Get their identity
from `IslandContext`. Interact runs `authorize()` before `updated()`, the
action and rendering.

Interact queues actions in order within an island and never retries them
automatically. A save can succeed even if the response never reaches the
browser. Before offering a **Try again** button, consider what would happen
if the operation ran twice. See [Handling failures](/guide/failures).

An action can also [redirect](/guide/redirects-and-downloads) or start a
[download](/guide/redirects-and-downloads#downloads). The template still
uses `$server.call()`.

## Listening for events

Use `#[Action(on: 'article-saved')]` to [listen for a browser event](/guide/events#action-listeners).
Interact matches event details to PHP parameters by name.

## Renderless actions {#renderless-actions}

Only one number changes on each click. Why send back the whole button
and paragraph? With `#[Action(render: false)]`, PHP can send the new count
and let Alpine display it with `x-text`.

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

PHP still runs the action and sends back state and events. Interact skips
`viewData()`, rendering and the resulting HTML update.

**Count stuck at zero?** Check who’s printing it. If you kept the
Quickstart’s `{$this->count}`, you’re still looking at the HTML PHP
sent on the first render. Use `x-text` as above to see the count change
on every click.

Child islands stay interactive and keep their current markup until the
next render. The [draft editor](/demo#renderless-actions) uses this approach
to save a draft while leaving the form in place.

### Conditional rendering

Suppose you also have a summary that PHP should update every ten clicks.
Use a regular `#[Action]` and call `$this->skipRender()` on the clicks in between.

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

If a report takes a while to generate, you can show progress as the action
runs. Mark the method with `#[Action(stream: true)]` and use `stream()`,
`streamElement()` or `streamEvent()`. Call the action with `$server.call()`
as usual.

Add `render: false` to keep the streamed output in place when the action
finishes. See [Streaming](/guide/streaming) for targets, completion and
deployment requirements.
