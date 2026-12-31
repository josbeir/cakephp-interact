---
name: interact-docs-writing
description: Write or revise public CakePHP Interact documentation in a friendly, practical voice. Use for guides, tutorials, API and directive reference, and editorial reviews of docs prose.
---

# Writing for CakePHP Interact

Picture a fellow CakePHP developer pulling up a chair. They know what a
finder is. They’ve never used Interact, and they’d quite like to get back
to the article list they were building.

Give them the advice you’d give in person. Use “you”, contractions and
familiar CakePHP names. Have an opinion when it helps them choose. Say
what would change your mind. A little dry humour is welcome when it comes
naturally. Nobody needs a joke while they’re trying to recover a failed save.

## Match the moment

Read the closest example in the repository before drafting. Borrow the
way it helps the reader, without copying its opening or rhythm.

- **Introduction** (`docs/index.md`). Start with a familiar job. Show the
  small change the reader wants and the work Interact takes off their hands.
- **Quickstart** (`docs/getting-started.md`). Get something working early.
  Invite the reader to try a small experiment. Let what happens on screen
  give them a reason to care about the next concept.
- **Guides** (`docs/guide/islands.md`). Offer a sensible starting point and
  a concrete sign that it’s time to do things differently.
- **Actions and failures** (`docs/guide/actions.md`). Explain what someone
  can actually send, what PHP checks and what the user sees. Be calm and
  precise about permissions, data loss and retries.
- **Reference**. Imagine someone landing halfway down the page from search.
  Put the answer, spelling, default or smallest useful example right there.
  Keep headings searchable. A well-chosen example can carry all the warmth
  a reference entry needs.

## What changes in the edit?

**Give a reason for the default.**

> Before — The loading indicator has a configurable delay of 200 ms.
>
> After — A quick save can finish before you’ve even seen the spinner.
> That’s why `$server.loading()` waits 200 ms by default.

**Give advice the reader can act on.**

> Before — Stable keys are required for repeated islands.
>
> After — Use the article ID as the key. Sort the list by title and the
> first row might be a different article. Its ID still goes with it.

**Name the consequence.**

> Before — Synchronization and persistence are separate concerns.
>
> After — You can send a draft to PHP to preview it. The article in the
> database stays exactly as it was until your code saves it.

Read the passage aloud, including the lines either side of the code. Keep
the sentence that answers “why would I do that?” Cut introductions that
could belong to any library, praise for the tool, and commentary that
reads the code back to the reader. If every section opens with a question,
keep the one a developer would actually ask.

Check the advice against the implementation or a working example. Follow
the repository’s `AGENTS.md` for example conventions, links and verification.
