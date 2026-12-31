---
title: Demo
description: Run the CakePHP Interact demo and explore its tested source.
---

# Demo

The demo is the CakePHP application that runs in Interact’s HTTP and browser
tests. [Browse the examples](#try-the-interactions) or run them locally.

## Run the demo

From a [repository checkout](https://github.com/josbeir/cakephp-interact/tree/cake6),
use PHP 8.5 with SQLite support, Composer, Node 24.11+ or Node 26+, and Docker.

```sh
composer install
npm ci
npm run build
composer preview
```

Open **http://127.0.0.1:8765**. Edit an article, then search the list.
The demo creates its own sample data and signs you in with a test identity.
Use your own authentication in production.

## Try the interactions

Open a path on the demo server, then follow the source links to see how
it works. In [the demo application](https://github.com/josbeir/cakephp-interact/tree/cake6/tests/test_app),
look under `templates/island/` for island templates and `templates/` for the
pages that mount them.

| Interaction                                                                                                                                         | Source                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| <span id="dependent-fields"></span>`/`<br>Search articles, save one editor, preserve another draft, and choose dependent fields                     | [Listing](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Article/ListingIsland.php), [dependent fields](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/DependentSelectsIsland.php) |
| <span id="forms"></span>`/forms`<br>Edit an article and its comments, check validation and save                                                     | [Form island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Article/FormIsland.php), [Table](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Model/Table/FormArticlesTable.php)           |
| <span id="renderless-actions"></span>`/renderless`<br>Save drafts without replacing the view, with normal validation recovery                       | [Draft editor](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/DraftEditorIsland.php)                                                                                                                                 |
| <span id="widgets"></span><span id="polling"></span>`/playground`<br>Try counters, conditional forms, tasks, polling, widgets, and failure recovery | [Page mounts](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/Articles/playground.php), [widget wrapper](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/resources/ts/enhanced-select.ts)        |
| <span id="search"></span>`/search`<br>Filter 1,200 resources, sort, paginate, and restore URL state                                                 | [Search island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/ResourceSearchIsland.php), [Table finders](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Model/Table/ResourcesTable.php)  |
| <span id="previous-next"></span>`/search/previous-next`<br>Try simple and cursor pagination                                                         | [Simple island][simple-resources], [Cursor island][cursor-resources], [Template][resource-feed]                                                                                                                                                        |
| <span id="multiple-paginators"></span>`/search/multiple`<br>Paginate Resources and Articles independently in one island                             | [Overview island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/LibraryOverviewIsland.php), [Template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/library_overview.php) |
| <span id="url-bindings"></span>`/demo/url-state`<br>Share filters and restore history without losing drafts                                         | [URL filters island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/UrlFiltersIsland.php), [Template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/url_filters.php)        |
| <span id="child-inputs"></span>`/composition`<br>Bind reusable child inputs and send reactive parent props                                          | [Parent](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Composition/OrderIsland.php), [picker](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Composition/PickerIsland.php)        |
| <span id="uploads"></span>`/uploads`<br>Stage documents, manage attachments, validate, and save                                                     | [Upload island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/DocumentUploadIsland.php), [application Form](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Form/DocumentForm.php)        |
| <span id="lazy-loading"></span>`/loading`<br>Explore loading modes, custom placeholders, and nested preservation                                    | [Page mounts](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/Loading/index.php)                                                                                                                                       |
| <span id="navigation"></span>`/navigation`<br>Navigate ordinary CakePHP routes while preserving a layout notebook                                   | [Controller](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Controller/NavigationController.php), [page](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/Navigation/index.php)              |
| <span id="redirects-and-downloads"></span>`/outcomes`<br>Save and redirect, request an authorized download, and navigate explicitly                 | [Actions](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/ActionOutcomesIsland.php), [controller](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Controller/OutcomesController.php)        |
| <span id="streaming"></span>`/streaming`<br>Stream text, native elements, and progress during one action                                            | [Report island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Streaming/ReportIsland.php), [template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/Streaming/report.php)  |
| `/page`<br>Update a whole-page island while its layout stays in place                                                                               | [Controller](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Controller/ArticlesController.php)                                                                                                                              |

See also [realtime messages](#realtime-demo), [events](#dynamic-events),
[error recovery](#recovery) and [debugging](#debugging).

## Inline rendering

On `/playground`, try the
[counter](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/CounterIsland.php),
[server clock](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/ServerClockIsland.php)
and [quick vote](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/QuickVoteIsland.php).
Each class [returns its own HTML](/guide/islands#inline-rendering). The
[task board template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/task_board.php)
uses the same [expression helper](/reference/server#php-expression-helper) with
HTML and FormHelper.

## Realtime demo

`composer preview` includes realtime support. Open
**http://127.0.0.1:8765/realtime** in two tabs. The launcher provisions an
isolated FrankenPHP container with PHP 8.5, CakePHP, and its built-in Mercure 1.x
hub on port 8765. The first run builds the image; later runs reuse Docker’s cache.
The launcher removes the container on exit and retains the demo database. Stop any existing preview on port 8765 first.

Share the working demo with `ngrok http 8765`. Browser subscriptions use
`/.well-known/mercure` on the current origin, so both the app and hub travel through
the same tunnel. PHP publishes through the internal address. No public URL setting
or second tunnel is needed.

The container invokes CakePHP's `server --frankenphp` command. The demo's
`ServerCommand` enables `--mercure` and disables SSE compression. This runs ordinary
PHP requests without worker mode. The image pins FrankenPHP 1.13.3 and installs
CakePHP's required Intl extension. The same launcher starts isolated app/hub
instances for the browser tests.

<span id="realtime"></span>
The chat room stores messages in SQLite and refreshes an independent feed in every
subscribed tab. Type in one tab while sending from another: incoming messages arrive
without disturbing your draft. Your own sends also refresh the feed through the
normal response, so the chat remains usable without a live connection. Reloading
restores the latest 50 messages. The room is shared by everyone visiting the demo;
“Only my tabs” sends a private message scoped to the current browser session.
Private history and subscriptions are authorized independently of the shared room.

“Ask demo assistant” streams a scripted reply into the same conversation, with
progress events, text chunks, and an HTML completion marker. Other tabs in the same
session receive it too. Assistant output is a temporary preview; saved messages
remain available after reloading.

Tested source: [composer island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Realtime/ChatIsland.php),
[feed island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Realtime/MessagesIsland.php),
[template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/Realtime/chat.php).
Start with the [two-tab notification walkthrough](/guide/realtime#send-a-notification-to-two-tabs)
for a smaller example to build in your own application. The [streaming walkthrough](/guide/streaming#stream-a-report-with-progress)
shows a report action without a realtime provider.

## Dynamic events

Open `/events`. Save article 1 to refresh the selected card, then save article 2
to refresh its own card. The unrelated card sends no request. Enter notes, change
**Watched article** to article 2, and save article 2 again: both cards receive the
same event. The selected card retains its identity and notes. Matching-event
counters show which cards responded.

Tested source:
[listener island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Article/EventSummaryIsland.php),
[parent island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Article/EventPanelIsland.php),
[template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/Article/event_panel.php).
See [dynamic event names](/guide/events#dynamic-event-names) for syntax and supported props.

## Recovery

Open **Playground** in the demo navigation (`/playground`) and scroll to
**Request recovery**, below the counters, workshop planner, and task board.
Enter a draft and try:

- **Simulate server failure**: edit again while requests are paused, then choose
  **Synchronize latest draft**. The newest text remains and the acceptance count
  stays unchanged until **Accept draft**.
- **Simulate expiry**: copy **Draft export**, follow **Reload page**, then open
  **Restore a copied draft** and paste the JSON. Restore it for review before
  accepting. Reloading alone does not restore it.
- **Expire demo sign-in**: copy the export and follow **Sign in again**.
  **Continue demo sign-in** renews the fixture session through a native
  CSRF-protected POST and returns to a fresh playground. Restore the copy there.

If you revisit or reload Playground while the demo sign-in is expired, it redirects
to the demo sign-in page. Continue there to return to the examples.

The sign-in page has no credentials and is not an authentication implementation.
The example keeps drafts out of browser storage and URLs. Invalid copied JSON or
unexpected fields produce validation feedback without changing the current draft.

Tested source:
[island](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/RecoveryIsland.php),
[template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/recovery.php),
[sign-in controller](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Controller/RecoveryController.php).
See [Error handling](/guide/failures#recovery) for recovery categories and application responsibilities.

## Debugging

Open `/debugging` from the demo navigation. Edit the message and try **Dump draft**,
**Stream three dumps**, or **Dump without rendering**. Clear the message before
**Dump and validate** to receive validation feedback alongside the dump.
**Dump then fail** deliberately throws after dumping; **Resume after failure**
restores normal requests.

The tested example uses [PlaygroundIsland](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/Debugging/PlaygroundIsland.php)
and its [template](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/Debugging/playground.php).
See [debugging](/guide/debugging) for viewer settings and DebugKit coexistence.

## Navigation head and CSP examples

Open `/navigation` and switch between Overview and Details. Each page has its own external stylesheet; the previous page's sheet is removed. A shared inline style uses `x-interact:asset="persist"` with a stable id and remains when absent from Details.

Follow **Try rotating CSP nonces** to `/navigation/nonces`. Each GET generates distinct script/style nonces. Switch pages and use Back/Forward: the nonce-authorized heading color changes while enhanced navigation retains the original browser policy. Leaving this example changes the policy and uses a native visit.

Tested source: [nonce page](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/Navigation/nonces.php), [demo security middleware](https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Middleware/DemoSecurityMiddleware.php).

## Source and reset

The demo uses the `TestApp` namespace. Adapt it to your application's namespace
when reusing its source. Props, drafts, authorization, validation, and saving
remain explicit in each interaction.

Article saves persist in `build/tmp/demo.sqlite`. To reset the data, stop the
server and tests, then delete that file. It is recreated on the next request.
`composer preview` enables OPcache and checks PHP file timestamps on every request,
so local edits appear immediately.

See [Contributing](/contributing) for test commands and [Troubleshooting](/troubleshooting)
for asset or update failures.

[simple-resources]: https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/SimpleResourcesIsland.php
[cursor-resources]: https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/src/Island/CursorResourcesIsland.php
[resource-feed]: https://github.com/josbeir/cakephp-interact/blob/cake6/tests/test_app/templates/island/resource_feed.php
