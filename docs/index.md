---
title: Introduction
description: Add live search, inline editing and other interactive features to a CakePHP page using PHP and Alpine.
---

<!-- #region introduction -->

# What is CakePHP Interact?

CakePHP Interact lets you build interactive pages with PHP and CakePHP
templates. **Interact handles the communication between the browser and
your PHP code.** You can update part of a page without writing a JavaScript
request handler or building a separate API endpoint for each interaction.

For example, to add live search to an article list, you bind the search field
to a PHP property and use it in your Table finder. As you type, Interact
sends the search term to CakePHP, receives the rendered HTML and updates
the list without reloading the page. The cursor stays in the search field.

The search field and results together form an **island**. Each island
handles its own updates. You can add one to an existing view or use one for
an [entire page](/guide/page-islands).

Combine islands with [enhanced navigation](/directives/navigate) and your
app can feel like a single-page application (SPA). Visitors can follow links
without a full page reload while CakePHP still handles routing and renders
each page on the server.

<span id="a-php-class-an-element-one-mount-call"></span>
<span id="build-an-interactive-region"></span>
<span id="your-first-island"></span>
<span id="quickstart"></span>
<span id="declare-an-island"></span>
<span id="mount-it-in-an-existing-page"></span>

[Install Interact](/installation) and [build your first island](/getting-started),
or [try the search demo](/demo#search).

## Features

- [State](/guide/state) and [actions](/guide/actions) let you keep values between requests
  and call PHP methods from your templates.
- [Form binding](/guide/forms) connects inputs to PHP properties and lets
  you show CakePHP validation errors alongside each field.
- [File uploads](/guide/uploads) include progress, cancellation and retries.
- [Pagination](/guide/pagination) works with CakePHP’s PaginatorHelper.
  You can keep filters, sort order and page numbers in the URL.
- [Nested islands](/guide/nesting) update independently and can communicate
  through props and events.
- [Polling](/directives/poll), [streaming](/guide/streaming) and
  [realtime subscriptions](/guide/realtime) let you show changes as they happen.
- [Page navigation](/directives/navigate) lets you keep parts of a layout
  in place as visitors follow links.

## A few examples

In an **article list**, give each row its own editor. When someone saves an
article, use an event to refresh the list. A draft in another row stays open.

On a **reporting page**, let people filter the data and generate a report.
Stream progress as PHP works, then offer the finished file for download.

[Explore more examples and their source code](/demo#try-the-interactions).

<span id="choose-your-next-step"></span>
<span id="add-an-independent-counter"></span>
<span id="write-the-element"></span>
<span id="write-the-template"></span>
<span id="optional-separate-template"></span>
<span id="reuse-an-action-template"></span>

## How does it fit into CakePHP?

Interact follows [CakePHP naming conventions](/guide/conventions). Call
`render('Counter')` on the Interact helper and it finds the matching files
automatically.

- Island class — `src/Island/CounterIsland.php`
- Default template — `templates/island/counter.php`

You can use your usual CakePHP helpers in the template. For a small island,
you can also [return HTML directly from the class](/guide/islands#inline-rendering).

<span id="application-owned-alpine"></span>

[Alpine](/guide/alpine) handles local interactions like opening a dropdown.
When a reader saves an edit, Interact calls your PHP action. Your application
checks permissions, validates the changes and saves the record.

[Follow a click from the browser to PHP and back](/how-it-works).

<!-- #endregion introduction -->
