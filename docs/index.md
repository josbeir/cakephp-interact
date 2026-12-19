---
title: Introduction
description: Add live search, inline editing and other interactive features to a CakePHP page using PHP and Alpine.
---

<!-- #region introduction -->

# What is CakePHP Interact?

CakePHP Interact is a plugin that lets you build interactive pages in PHP
with the CakePHP templates you already know.

Say you’ve built an article search. You’ve got a finder, a search field
and a perfectly good list of results. Now you’d like the results to update
as you type.

This is usually where you start writing JavaScript. You’ll need to send
the search term to CakePHP, get the results back and replace the list.
Oh, and keep the cursor in the search field.

**Interact handles that conversation between the browser and PHP for you.**
Bind the field to a PHP property and pass its value to your existing
finder. You get live results without writing a JavaScript request handler
or building a separate API endpoint.

<span id="a-php-class-an-element-one-mount-call"></span>
<span id="build-an-interactive-region"></span>
<span id="your-first-island"></span>
<span id="quickstart"></span>
<span id="declare-an-island"></span>
<span id="mount-it-in-an-existing-page"></span>

[Install Interact](/installation) and [build your first island](/getting-started),
or [try the search demo](/demo#search).

The search field and results make up an **[island](/guide/islands)**,
a part of the page that can update on its own. You can drop one into an
existing view or make the [whole page an island](/guide/page-islands).

Add [enhanced navigation](/directives/navigate) and your app can feel like
a single-page application (SPA). Visitors can follow links without a full
page reload. CakePHP still routes each request and renders the page.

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

Suppose two articles need a quick edit. Give each row in your **article
list** its own editor and you can save one article while the other draft
stays open. An event tells the list when to refresh.

Maybe your monthly **report** takes a minute to generate. While PHP works,
stream progress to the page. When the report’s ready, offer the file
for download.

[Explore more examples and their source code](/demo#try-the-interactions).

<span id="choose-your-next-step"></span>
<span id="add-an-independent-counter"></span>
<span id="write-the-element"></span>
<span id="write-the-template"></span>
<span id="optional-separate-template"></span>
<span id="reuse-an-action-template"></span>

## How does it fit into CakePHP?

If you’ve ever let CakePHP find a template for a controller action, you
know the idea. Ask the Interact helper to `render('Counter')` and it follows
[CakePHP naming conventions](/guide/conventions) to find these files.

- Island class — `src/Island/CounterIsland.php`
- Default template — `templates/island/counter.php`

You can use your usual CakePHP helpers in the template. For a small island,
you can also [return HTML directly from the class](/guide/islands#inline-rendering).

<span id="application-owned-alpine"></span>

Opening a dropdown? [Alpine](/guide/alpine) can handle that in the browser.
Saving an article takes a trip to the server. Interact calls your PHP
action, where you check permissions, validate the changes and save the record.

[Follow a click from the browser to PHP and back](/how-it-works).

<!-- #endregion introduction -->
