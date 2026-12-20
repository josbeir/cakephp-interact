---
title: 'Alpine basics'
description: Use Alpine for local state, events, bindings, and transitions; use Interact to connect them to PHP.
---

<span id="read-island-data-with-alpine-and-javascript"></span>
<span id="alpine"></span>

# Alpine basics {#alpine-and-interact}

Alpine lets you add behavior to HTML attributes. Interact includes Alpine
in its browser script. If you followed [Installation](/installation), you
can use the examples below without adding a script.

<span id="read-a-php-value-in-the-browser"></span>
<span id="know-which-data-reaches-javascript"></span>
<span id="use-inline-expressions-in-your-template"></span>
<span id="distinguish-browser-drafts-from-php-rendering"></span>

## Template expressions

Try this on a page that loads the Interact script. The button toggles a paragraph without
contacting the server.

```html
<div x-data="{ open: false }">
  <button type="button" @click="open = !open" :aria-expanded="open">
    Toggle details
  </button>
  <p x-show="open" x-transition x-cloak>
    These details are local to this page.
  </p>
</div>
```

`x-data` gives this block its own `open` value. `@click` runs an expression
when the button is pressed. `x-show` shows or hides the paragraph, and
`:aria-expanded` keeps the button’s accessible state in sync.

`@` is short for `x-on:` and `:` for `x-bind:`. Add
`[x-cloak] { display: none !important; }` to your stylesheet to hide the
paragraph until Alpine starts. `x-transition` animates changes to `x-show`.

## Local state and PHP state

Put this block inside the [counter’s template](/guide/islands#template-convention).
Keep the PHP count above it and replace the original button.

```html
<div x-data="{ open: false }">
  <button type="button" @click="open = !open" :aria-expanded="open">
    Toggle details
  </button>
  <p x-show="open" x-cloak x-text="'Current count: ' + $server.state.count"></p>
  <button
    type="button"
    @click="$server.call('increment')"
    :disabled="$server.busy"
  >
    Add one
  </button>
</div>
```

Open the details and press **Add one**. PHP changes the count. Alpine updates
the paragraph, and the details stay open as long as Interact keeps that
`x-data` element on the page.

Use `$server.state.count` directly to follow changes. Copying it into
`x-data` gives you only the initial value. Props and state are visible in
the browser. Values from `viewData()` stay in PHP unless you output them.

### Input binding

Bind a field with `x-model` for a browser-only value. Use
[`x-interact:model`](/directives/model) for a PHP property declared with
`#[State(writable: true)]`. Choose one binding per field.

### Events and request feedback

Use Alpine’s `$dispatch` and `@event` for local events. An island can also
[dispatch an event from PHP](/guide/events#dispatch).

Show a spinner with `x-show="$server.loading('save')"` or disable a button with
`:disabled="$server.pending('save')"`. Both observe the request without
sending another one.

## CSP build

The Composer bundle uses [Alpine's CSP build](https://alpinejs.dev/advanced/csp).
Object literals, property access,
arithmetic, ternaries, assignments, and method calls work in attributes without
`unsafe-eval`. Inline method definitions and arrow callbacks are not supported;
put them in an external `Alpine.data()` registration.

External files use normal JavaScript syntax. Applications owning their Alpine
instance can choose standard Alpine instead, subject to its `unsafe-eval`
requirement. See [installation](/installation#application-owned-alpine).

<span id="keep-server-scoped-to-its-island"></span>
<span id="access-server-from-a-javascript-file"></span>

## Custom JavaScript

The Composer runtime exposes `window.Alpine`. Register behavior in a plain
external script before the runtime starts:

```js
// webroot/js/counter-tools.js
document.addEventListener('alpine:init', () => {
  window.Alpine.data('counterTools', () => ({
    increment() {
      return this.$server.call('increment');
    },
  }));
});
```

Load it before the layout's Interact script block, with `defer`:

```php
<?= $this->Html->script('counter-tools', ['defer' => true]) ?>
<?= $this->fetch('script') ?>
```

Attach it inside the counter island:

```html
<div x-data="counterTools">
  <button type="button" @click="increment()">Add one</button>
</div>
```

Inside methods, use `this.$server`. In template expressions, use `$server`.
A registration can be reusable; each instance resolves to its nearest containing
island. Outside an island, `$server` is unavailable.

Keep automatic script loading enabled for this setup. Adding application
JavaScript does not require rebuilding Interact or importing another Alpine
instance. The [Quickstart counter](/getting-started) provides `increment()`.

## TypeScript components

If you write your Alpine components in TypeScript, wrap the object returned by
your factory in `defineIslandComponent()`. Your editor can then suggest
[`$server` methods](/reference/server) alongside Alpine’s `$refs`, `$dispatch`
and your own properties.

With the Composer browser script, install the Alpine types in your app
(`npm install -D @types/alpinejs`). Replace the JavaScript registration above
with this one in your app’s entry point. Load the compiled module before the
Interact script.

```ts
// resources/ts/app.ts
import { defineIslandComponent } from '../../vendor/josbeir/cakephp-interact/dist/component.js';

declare const Alpine: import('alpinejs').Alpine;

document.addEventListener('alpine:init', () => {
  Alpine.data('counterTools', () =>
    defineIslandComponent({
      increment() {
        return this.$server.call('increment');
      },
    }),
  );
});
```

Try typing `this.$server.` inside `increment()`. TypeScript knows the full
`IslandBridge` API and infers `Promise<RequestResult>` for the call. PHP still
checks the action name and arguments. Use method syntax so Alpine can supply
`this` when the method runs.

If you [build and install the local npm package](/installation#application-owned-alpine),
you can import the helper alongside the Interact plugin. Register your data
before your existing `Alpine.start()` call.

```ts
import interact, { defineIslandComponent } from '@josbeir/cakephp-interact';
```

Already have your own component helper? Both the Composer module above and
the npm package export `IslandBridge` and `RequestResult`. You can use
`import type` to type `$server` without changing how Alpine starts.

```ts
import type {
  IslandBridge,
  RequestResult,
} from '@josbeir/cakephp-interact/component';
```

The helper returns your object unchanged and loads no browser runtime. Only
use it for components mounted inside an island. It leaves ordinary Alpine
components and their types alone.

<span id="react-to-changing-server-data"></span>

## Watching state and cleaning up

Use `init()` for initialization and `$watch()` for accepted state changes.
Use `destroy()` to release library instances and resources. Keep library instances
outside reactive state, and return promises from request methods.

The [demo's enhanced select](/demo#widgets) includes a complete registration and
lifecycle handling. See [DOM protection](/directives/ignore) for display-only widgets.

<span id="alternative-application-owned-alpine"></span>

## Application-owned Alpine

If an application already starts Alpine, install Interact on that instance and
register application objects before the existing `Alpine.start()`. Disable
Interact's automatic script for this integration. The complete setup is in
[Installation](/installation#application-owned-alpine).
