---
title: x-interact:navigate
description: Visit normal CakePHP pages without restarting Alpine or explicitly persistent layout regions.
---

# x-interact:navigate

`x-interact:navigate` requests a normal CakePHP page and replaces the current page content without restarting Alpine. It works inside and outside islands.

::: code-group

```html [HTML]
<a href="/articles" x-interact:navigate>Articles</a>
```

```php [FormHelper]
<?= $this->Html->link('Articles', '/articles', ['x-interact:navigate' => true]) ?>
```

:::

The helper example uses CakePHP's HtmlHelper for links. Both examples keep a real `href` for native navigation.

## Page requests

Return a complete page from your usual CakePHP GET route. Keep the
[Interact helper and layout script block](/installation) on both pages.
Middleware, authorization and the controller run for each visit.

Page islands mount afresh. To keep a player or sidebar open, mark its layout
region with [`x-interact:persist`](/directives/persist).

Modified clicks, downloads, external links, other browsing contexts,
same-page fragments and forms keep their native behavior. The browser also
takes over if assets fail, the document is unsupported, or the session,
security policy or deployment becomes incompatible. Actions never replay automatically.

## Prefetching

By default Interact starts fetching when you press the primary mouse button.
The page changes only when you complete the click. To start sooner, add `.hover`.

```html
<a href="/articles" x-interact:navigate.hover>Articles</a>
```

Hover or keyboard focus starts the request after 60 ms. Leaving sooner cancels
the timer. The prefetched page stays inactive until you visit it.

Use `.no-prefetch` to disable mouse-down and hover prefetching for a link:

::: code-group

```html [HTML]
<a href="/reports" x-interact:navigate.no-prefetch>Reports</a>
```

```php [FormHelper]
<?= $this->Html->link('Reports', '/reports', ['x-interact:navigate.no-prefetch' => true]) ?>
```

:::

The link still uses enhanced navigation on click or keyboard activation.
`.no-prefetch` takes precedence over `.hover` in either modifier order.
Keep GET routes safe to run even when the reader never follows the link.

::: details How long does a prefetched response last?

Hover, focus, mouse-down and click on the same link share one request.
A press takes over from hover until the click or cancellation. The click
consumes the response once, even with `no-store`, `no-cache` or no freshness
information. Scripts, polling, uploads and deferred islands wait for the visit.

Leaving or blurring the link ends an unused hover. Dragging, releasing
outside, a release without a handled click or keyboard input ends a press.
Either ends if the window loses focus or the link changes destination or disappears.

After cancellation, only completed responses with explicit Cache-Control
freshness can be reused, for at most 30 seconds. Interact discards pending
requests and uncached responses. Navigation and island requests invalidate
unused prefetched pages.

:::

## Scroll and focus

New visits scroll to the top, or to the fragment target. Back and Forward fetch fresh HTML and restore the history entry's page scroll. Same-page history created by [URL bindings](/guide/url-state) continues restoring island properties without replacing the document.

```html
<a href="/articles?page=2" x-interact:navigate.preserve-scroll>Next page</a>
```

`.preserve-scroll` retains the page's current scroll on that visit. Scrollable regions inside retained DOM keep both scroll axes automatically. Retained focused controls keep focus and selection; otherwise the destination's autofocus control or main content receives focus.

## Active links

Matching navigation links automatically receive `aria-current="page"`, including links inside persistent regions. Matching uses the same origin and exact path, ignores query strings and fragments, and normalizes trailing slashes.

```css
nav a[aria-current='page'] {
  font-weight: bold;
}
```

Classes and styling remain application-owned. No additional active-link directive is required.

### Active trails

Add `.trail` to mark a section link on its own page and descendant paths:

::: code-group

```html [HTML]
<a href="/articles" x-interact:navigate.trail>Articles</a>
```

```php [FormHelper]
<?= $this->Html->link('Articles', '/articles', ['x-interact:navigate.trail' => true]) ?>
```

:::

Interact manages the boolean `data-interact-active-trail` attribute; do not set it yourself. Links without `.trail` keep exact-page matching and receive no trail attribute. `aria-current="page"` continues to identify only exact matches.

For the link above:

| Current path        | `aria-current="page"` | `data-interact-active-trail` |
| ------------------- | --------------------- | ---------------------------- |
| `/articles`         | Present               | Present                      |
| `/articles/42/edit` | Absent                | Present                      |
| `/articles-archive` | Absent                | Absent                       |

```css
nav a[data-interact-active-trail] {
  font-weight: bold;
}

nav a[aria-current='page'] {
  text-decoration: underline;
}
```

Trail matching requires the same origin and complete, case-sensitive path segments. It ignores query strings and fragments and normalizes trailing slashes. A link to `/` matches only the root page. Matching follows URL ancestry, independently of CakePHP route names.

Both attributes update when links initialize, destinations change, or the current URL changes, including Back/Forward and links inside persistent regions. Combine `.trail` with `.hover` and `.preserve-scroll` in any order.

## Loading feedback

The Alpine store `$store.interactNavigation` describes page visits independently of any island's `$server` request activity. Interact ships no indicator markup, CSS file, or injected styles.

Use Alpine's `x-show` and attribute bindings to present this activity, just as
with [island request feedback](/guide/alpine#events-and-request-feedback).

```html
<span
  x-data
  x-show="$store.interactNavigation.loading({ delay: 300 })"
  x-cloak
  role="status"
>
  Loading page…
</span>
```

| Member                    | Behavior                                        |
| ------------------------- | ----------------------------------------------- |
| `pending`                 | True immediately during a visit                 |
| `loading()`               | True after 200 ms of continuous activity        |
| `loading({ delay: 300 })` | Use an indicator-specific delay in milliseconds |

The default delay follows [JavaScript configuration](/configuration#javascript-configuration). Delay accepts whole milliseconds from 0 to 60,000. Activity includes fetching, required assets, replacement, and initialization. Prefetching alone does not show feedback. Completion, cancellation, and failures clear timers; older requests cannot hide feedback for a newer visit. Use your application's existing `x-cloak` rule.

See the [tested navigation example](/demo#navigation) for an application-styled top bar.

## Document events

These standard DOM events are dispatched on `document` and can also be observed with Alpine's `.document` event modifier.

| Event                       | Timing                                                                          |
| --------------------------- | ------------------------------------------------------------------------------- |
| `interact:navigate`         | Before starting a visit; cancelable                                             |
| `interact:navigating`       | Immediately before replacing page content                                       |
| `interact:navigated`        | After Alpine initialization, focus, and scroll; also once after initial startup |
| `interact:navigation-error` | Before a failed visit falls back to native navigation                           |

`event.detail.url` is the destination URL object. `event.detail.history` identifies a cross-page Back/Forward visit. The error event additionally exposes `cause` for diagnostics.

```js
document.addEventListener('interact:navigate', (event) => {
  if (hasUnsavedChanges() && !confirm('Leave this page?')) {
    event.preventDefault();
  }
});

document.addEventListener('interact:navigated', () => {
  initializePageIntegrations();
});
```

The functions above are application-supplied. Global listeners survive page visits; register them once. Use Alpine cleanup for page-local widgets. `DOMContentLoaded` and `alpine:init` do not fire again.

## Head elements and scripts

Navigation reconciles the destination's head in declaration order. Equivalent elements are reused one-to-one, including repeated metadata. Obsolete page stylesheets, inline styles, canonical links, and metadata are removed. Stylesheets and inline styles keep their interleaved cascade order. Head elements inserted later by application JavaScript remain after server-declared elements.

New required stylesheets download concurrently while the current page remains styled. Only the winning visit activates them and replaces the head and body. Disabled and alternate stylesheets retain their native attributes. Failed or superseded visits remove staged styles without removing the current page's styles.

External scripts execute once per browser document, before incoming Alpine initialization. Removing a script tag cannot undo its code or listeners. Register late-loaded Alpine components immediately when Alpine already exists, rather than waiting for `alpine:init`. Alpine and Interact bootstrap scripts are not rerun. Data scripts such as `application/json` remain inert. Executable inline scripts, import maps, `<base>`, and `http-equiv` metadata require a native visit.

Use [x-interact:asset](/directives/asset) to reload on changes to versioned application bundles or explicitly retain a shared stylesheet. Unmarked page styles are removed when absent from the destination.

### CSP nonces

Nonce-only CSP rotation supports enhanced navigation. Interact maps nonce values advertised by the destination's CSP response headers to the active document's corresponding script/style nonces. Unrecognized values are not granted a nonce. The original browser policy remains active, and this does not enable executable inline scripts.

Changes to policy directives, sources, nonce relationships, session identity, or runtime compatibility require a native visit. The same checks apply to prefetched responses and history restoration. See [security](/security#enhanced-navigation).

Interact's document middleware records compatibility after application middleware has produced the response. Keep it outside middleware that changes document security headers. Headers added by later plugin or infrastructure middleware are not covered by its fingerprint; place the document middleware outside that middleware too, or use native navigation for those pages. Nonce markers must agree with the fetched response's actual CSP headers.

Set [`Interact.navigationVersion`](/configuration#navigation-compatibility) when application-owned assets change incompatibly without changing a tracked head asset. The packaged runtime fingerprint is tracked automatically only when the helper includes that runtime. See [redirects](/guide/redirects-and-downloads).

## Options

| Modifier           | Behavior                                                                  |
| ------------------ | ------------------------------------------------------------------------- |
| `.hover`           | Prefetch after 60 ms of hover or focus                                    |
| `.no-prefetch`     | Disable mouse-down and hover prefetching while retaining enhanced visits  |
| `.preserve-scroll` | Retain current page scroll for the visit                                  |
| `.trail`           | Mark the current page and URL ancestors with `data-interact-active-trail` |

The directive accepts no expression. Combine modifiers when needed.
