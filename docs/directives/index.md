---
title: 'HTML directives'
description: Look up Interact template directives and their supported options.
---

<span id="template-api"></span>
<span id="combine-bindings-in-a-form"></span>
<span id="use-ordinary-alpine-for-presentation"></span>

# HTML directives

Use `x-interact:*` attributes to connect a template to PHP or to change how
links load a page. For local interactions like opening a menu, use
[Alpine directives](/guide/alpine).

| Directive                                     | Use it to                                      |
| --------------------------------------------- | ---------------------------------------------- |
| [`x-interact:model`](/directives/model)       | Bind a field or a whole form to writable state |
| [`x-interact:submit`](/directives/submit)     | Submit a form once without a page reload       |
| [`x-interact:poll`](/directives/poll)         | Refresh an island at intervals                 |
| [`x-interact:ignore`](/directives/ignore)     | Leave a widget’s markup alone during an update |
| [`x-interact:stream`](/directives/stream)     | Display incoming text or HTML                  |
| [`x-interact:on:event`](/directives/on)       | Handle a streamed or realtime event            |
| [`x-interact:navigate`](/directives/navigate) | Follow a link without restarting Alpine        |
| [`x-interact:persist`](/directives/persist)   | Keep a layout region between visits            |
| [`x-interact:asset`](/directives/asset)       | Reload changed scripts or retain shared styles |

### When can I leave out the value?

- `x-interact:model` can [use the control’s name](/directives/model#name-inference).
- `x-interact:navigate` uses the link’s `href`.
- `x-interact:poll` calls `$server.sync()` by default.
- `x-interact:ignore` takes no value.

Supply an explicit value for the other directives. To run a PHP action on
a click, use Alpine’s `@click` with [`$server.call()`](/reference/server#call).
