---
title: How it works
description: Follow a counter and a search island from the initial CakePHP view to independent browser updates.
---

# How it works

CakePHP renders the page once. After that, a click can update just the
island that handled it.

## Local interactions and PHP updates

Use Alpine to open a menu with `@click="open = !open"`. That stays in the browser.
To change a PHP value, call an action with `@click="$server.call('increment')"`.
The [Quickstart](/getting-started) counter generates that expression with
`$server->call('increment')` in PHP.

## One view, several islands

Imagine a counter beside a search box. The page calls the Interact helper
twice, once for each island. The counter keeps its HTML in the class.
The search results use a CakePHP template.

<figure class="interact-flow" aria-labelledby="composition-caption">
  <div class="flow-heading"><span class="flow-dot"></span> Initial page request <span class="flow-tag">Server → browser</span></div>
  <div class="flow-node">
    <span class="flow-label">CakePHP route</span>
    <strong>Controller action</strong>
    <span>Prepares the surrounding page.</span>
  </div>
  <div class="flow-arrow" aria-hidden="true">↓</div>
  <div class="flow-node">
    <span class="flow-label">Hosting view · AppView</span>
    <strong>Layout + page template</strong>
    <span>Normal page content, with a mount call for each island.</span>
  </div>
  <div class="flow-branches">
    <div class="flow-lane">
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-mount">
        <span class="flow-label">Mount · InteractHelper</span>
        <code>render('Counter')</code>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-island">
        <span class="flow-label">PHP island</span>
        <strong>CounterIsland</strong>
        <span>Count state + increment action</span>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node">
        <span class="flow-label">Inline HTML</span>
        <strong>CounterIsland::render()</strong>
        <span>Returns the count and button.</span>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-browser">
        <span class="flow-label">Browser region</span>
        <strong>Count: 0</strong>
        <span>“Add one” updates this counter.</span>
      </div>
    </div>
    <div class="flow-lane flow-lane-search">
      <span class="flow-mobile-branch">Another mount in the same hosting view</span>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-mount">
        <span class="flow-label">Mount · InteractHelper</span>
        <code>render('ResourceSearch')</code>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-island">
        <span class="flow-label">PHP island</span>
        <strong>ResourceSearchIsland</strong>
        <span>Search state + result data</span>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node">
        <span class="flow-label">CakePHP template</span>
        <strong>resource_search.php</strong>
        <span>Renders the search field and results.</span>
      </div>
      <div class="flow-arrow" aria-hidden="true">↓</div>
      <div class="flow-node flow-browser">
        <span class="flow-label">Browser region</span>
        <strong>Search results</strong>
        <span>Typing updates this listing.</span>
      </div>
    </div>
  </div>
  <figcaption id="composition-caption">Each island keeps its own state. The counter and search can update independently.</figcaption>
</figure>

## From interaction to HTML update

Follow the first click on **Add one**.

<figure class="interact-flow" aria-labelledby="update-caption">
  <div class="flow-heading"><span class="flow-dot"></span> Add one <span class="flow-tag">Counter update</span></div>
  <div class="flow-node flow-browser">
    <span class="flow-label">1 · Browser</span>
    <strong>Send the increment action</strong>
    <span>The browser sends the action name and the counter’s signed state.</span>
  </div>
  <div class="flow-arrow" aria-hidden="true">↓</div>
  <div class="flow-node">
    <span class="flow-label">2 · CakePHP update endpoint</span>
    <strong>Restore the counter</strong>
    <span>Interact checks the signature, restores 0 on a fresh instance and checks access.</span>
  </div>
  <div class="flow-arrow" aria-hidden="true">↓</div>
  <div class="flow-node flow-island">
    <span class="flow-label">3 · CounterIsland</span>
    <strong>increment() → render()</strong>
    <span>PHP adds one and returns the new HTML and signed state.</span>
  </div>
  <div class="flow-arrow" aria-hidden="true">↓</div>
  <div class="flow-node flow-browser">
    <span class="flow-label">4 · Browser</span>
    <strong>Count: 0 → Count: 1</strong>
    <span>The browser updates the counter. Anything you typed into the search box stays there.</span>
  </div>
  <figcaption id="update-caption">The controller action, layout and mount() only ran on the first page load.</figcaption>
</figure>

Your application still checks permissions on every request. Signing the
state prevents tampering. It doesn’t hide the values from the browser.
See the [lifecycle](/guide/lifecycle) for the exact order of the hooks.

## Nested and page islands

Use [nested islands](/guide/nesting) when one island renders another, such
as a list with an editor for each row. Use a [page island](/guide/page-islands)
when the interactive region fills the entire page inside its layout.

<style scoped>
.interact-flow {
  margin: 24px 0;
  padding: 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg-alt);
  font-size: 14px;
  line-height: 1.6;
}

.flow-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.flow-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
}

.flow-tag {
  margin-left: auto;
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 400;
}

.flow-node {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  overflow-wrap: anywhere;
}

.flow-node strong {
  color: var(--vp-c-text-1);
  font-size: 15px;
  font-weight: 600;
}

.flow-label {
  color: var(--vp-c-text-2);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.flow-arrow {
  height: 32px;
  color: var(--vp-c-text-3);
  font-size: 24px;
  line-height: 32px;
  text-align: center;
}

.flow-branches {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.flow-lane {
  display: grid;
  grid-template-rows: 32px auto 32px 1fr 32px 1fr 32px 1fr;
}

.flow-island {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.flow-mobile-branch {
  display: none;
}

.flow-browser {
  border-color: var(--vp-c-green-2);
  background: var(--vp-c-green-soft);
}

.flow-mount code {
  padding: 0;
  background: transparent;
  font-size: 12px;
  white-space: normal;
}

.interact-flow figcaption {
  margin-top: 20px;
  color: var(--vp-c-text-2);
  font-size: 13px;
}

@media (max-width: 599px) {
  .interact-flow {
    padding: 16px;
  }

  .flow-tag {
    width: 100%;
    margin-left: 16px;
  }

  .flow-branches {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .flow-lane {
    grid-template-rows: none;
  }

  .flow-lane-search {
    margin-top: 20px;
    padding-top: 12px;
    border-top: 1px dashed var(--vp-c-divider);
  }

  .flow-mobile-branch {
    display: block;
    color: var(--vp-c-text-2);
    font-size: 12px;
    text-align: center;
  }
}
</style>
