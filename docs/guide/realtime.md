---
title: Realtime subscriptions
description: Build a two-tab notification, refresh server-rendered content, and publish text or HTML through any provider adapter.
---

# Realtime subscriptions

Realtime subscriptions let one request or background job update several open
tabs. To show progress during one action, use [streaming](/guide/streaming).

## Before you start

After [installation](/installation), connect a [realtime provider](/guide/realtime-providers).
The same PHP examples work with Mercure or your own adapter.

<span id="listen-with-alpine"></span>

## Send a notification to two tabs

Create `src/Island/NoticeIsland.php` and `templates/island/notice.php`, then put the
mount call in an existing page template:

::: code-group

```php [Island]
<?php
declare(strict_types=1);

namespace App\Island;

use Interact\Attribute\Action;
use Interact\Island;
use Interact\IslandContext;
use Interact\Realtime\PublisherInterface;
use Interact\Realtime\Subscription;

/**
 * Sends a public demonstration notification to every subscribed tab.
 */
class NoticeIsland extends Island
{
    public function __construct(protected readonly PublisherInterface $publisher)
    {
    }

    /**
     * Listen for notifications on the shared demonstration topic.
     *
     * @return list<Subscription>
     */
    public function subscriptions(IslandContext $context): array
    {
        return [
            Subscription::listen('demo/notifications', event: 'notification', private: false),
        ];
    }

    /**
     * Publish without replacing the local notification markup.
     */
    #[Action(render: false)]
    public function notify(): void
    {
        $this->publisher->publishEvent(
            'demo/notifications',
            'notification',
            ['text' => 'Notification sent at ' . date('H:i:s')],
            private: false,
        );
    }
}
```

```php [Template]
<?php
declare(strict_types=1);
/** @var \Interact\View\TemplateView $this */
?>
<div
    x-data="{ notification: '' }"
    x-interact:on:notification="notification = $event.detail.text"
>
    <p>Connection: <span x-text="$server.realtime.status"></span></p>
    <?= $this->Form->button('Send notification', [
        'type' => 'button',
        '@click' => '$server.call("notify")',
        ':disabled' => '$server.pending("notify") || $server.realtime.status !== "connected"',
    ]) ?>
    <p role="status" x-text="notification || 'No notifications yet.'">No notifications yet.</p>
</div>
```

```php [Mount]
<?= $this->Interact->render('Notice') ?>
```

:::

Open the page in two tabs. When both show **connected**, click **Send notification**
in either tab. Both show the sent time without a page reload. The button calls
`notify()`, the publisher sends the message, and each subscribed island evaluates
its `x-interact:on:notification` expression.

Everyone subscribed to `demo/notifications` can read these public messages. [Private topics](#private-topics) require
application-owned access control.

### Topic, event, and target

| Name   | Meaning                                                  | In these examples              |
| ------ | -------------------------------------------------------- | ------------------------------ |
| Topic  | Which islands can receive a publication                  | `demo/notifications`           |
| Event  | Which kind of message a subscription or listener handles | `notification`                 |
| Target | Which text/HTML region receives display output           | `output` in the examples below |

The publisher and subscription must agree on the topic and event. A listener
receives the application payload directly in `$event.detail`; Interact handles
island ownership and cleanup. See [`x-interact:on`](/directives/on) for its options.

## Subscription modes

| Declaration                                    | Use it to                                  |
| ---------------------------------------------- | ------------------------------------------ |
| `Subscription::listen($topic, event: $event)`  | React in Alpine with `x-interact:on:event` |
| `Subscription::refresh($topic, event: $event)` | Fetch fresh PHP-rendered HTML when safe    |
| `Subscription::stream($topic, event: $event)`  | Append or replace text/HTML targets        |

Topics match exactly; wildcard subscriptions are not supported. Omit `event` to
receive every event on the topic. Declarations run after mount and on subsequent
updates; lazy islands subscribe after initialization.

The next examples adapt the same `NoticeIsland`. Keep the button and publisher
from the first example. Each variation changes the subscription, the body of
`notify()` and the markup that displays the result.

## Refresh server-rendered HTML

Use `refresh()` when PHP needs to read the latest data. For example, after
saving an article you could ask every open list to rerun `viewData()`. Try
the same pattern with a clock.

::: code-group

```php [Island]
public function subscriptions(IslandContext $context): array
{
    return [
        Subscription::refresh('demo/clock', event: 'clock-updated', private: false),
    ];
}

#[Action(render: false)]
public function notify(): void
{
    $this->publisher->publishEvent('demo/clock', 'clock-updated', private: false);
}

public function viewData(): array
{
    return ['updatedAt' => date('H:i:s')];
}
```

```php [Template]
<p>Last rendered by PHP: <time><?= \Cake\Core\h($updatedAt) ?></time></p>
```

:::

Replace the notification paragraph with the time and remove the two Alpine
attributes from the outer `div`. Reload both tabs, wait a few seconds and click
**Send notification**. Both tabs request fresh HTML. If you have unsent edits,
[the refresh waits](#refreshes-and-drafts).

## Append text

Use `stream()` when the message contains the text to display. Replace the
notification paragraph with a target named `output`.

::: code-group

```php [Island]
public function subscriptions(IslandContext $context): array
{
    return [Subscription::stream('demo/feed', event: 'line', private: false)];
}

#[Action(render: false)]
public function notify(): void
{
    $this->publisher->publishText(
        'demo/feed',
        'line',
        'output',
        'Received at ' . date('H:i:s') . "\n",
        options: ['private' => false],
    );
}
```

```html [Template]
<pre x-interact:stream="output"></pre>
```

:::

Each click adds a line in both tabs. The third argument to `publishText()`
matches the name on the `pre` element. HTML characters appear as literal text.

## Replace HTML

Keep the `demo/feed` subscription. Change the publisher and the target together
to send a formatted result. The browser rejects a mismatch between text and HTML.

::: code-group

```php [Island]
#[Action(render: false)]
public function notify(): void
{
    $this->publisher->publishHtml(
        'demo/feed',
        'line',
        'output',
        '<strong>Report ready.</strong>',
        options: ['replace' => true, 'private' => false],
    );
}
```

```html [Template]
<div x-interact:stream.html="output"></div>
```

:::

For dynamic HTML, render a CakePHP element and escape its values. Keep controls
outside [display targets](/directives/stream). A normal render or reload replaces
streamed content. Save anything you want to keep, as in the [chat demo](/demo#realtime).

## Publish events, text, and HTML

`PublisherInterface` can also be injected into controllers, services, and queue tasks.
Use `publishEvent($topic, $event, $detail, private: ...)` for notifications or
refresh signals. `publishText()` and `publishHtml()` take topic, event, target,
content, and `options: ['replace' => ..., 'private' => ...]`. Display publications
append by default; all publication methods default to private delivery.

Publish after a successful transaction commit. Failures throw and are not
automatically retried; application queues and outboxes own durable delivery.

::: details Message identities and limits

For an application-managed message ID, call `publish($topic, $message, private: true)`
with `Interact\Realtime\Message`. `Message::event()`, `Message::text()`, and
`Message::html()` construct messages; `new Message('changed', detail: $data, id: $id)`
retains an application-selected identity. Reuse that identity in your own retry workflow.

Topics are bounded exact identifiers. Events and targets use lowercase names
matching `[a-z][a-z0-9:-]*`. Each encoded message is limited to 1 MiB, including
its ID, topic, event, JSON record detail, and optional display output. Each island
supports 128 declarations; an authorization batch supports 64 islands and a 1 MiB request.

:::

## Private topics

Subscriptions and publications default to `private: true`. The public examples
above explicitly set `private: false` at both ends. For user or resource-specific
messages, derive the topic from an authorized resource or current request identity
and enforce access in `authorize()` on the receiving island. A topic's name is not
an access check. See the [session-private chat example](/demo#realtime).

## Refreshes and drafts

Automatic refreshes wait while an island has unsent drafts, validation errors, or
work in progress. They also wait while the document is hidden. Event listeners
and explicit display updates can still run immediately.

`$server.realtime.stale` indicates that a refresh is waiting. Use ordinary Alpine
presentation if the application needs to show it; see [`$server.realtime`](/reference/server#realtime).

::: details Refresh scheduling

Invalidations coalesce for 100 ms, with at most one active automatic refresh and
one pending follow-up per island. Refreshes use the ordinary synchronization queue.
Pending controls, uploads, queued requests, paused recovery, URL restoration, and
enhanced navigation also defer refreshing. Only an authoritative render whose
request began after the invalidation clears stale status; a renderless action does not.

:::

## Connection sharing and recovery

Islands in the same tab and authorization scope share provider connections across
their topics, with up to 64 islands per connection. Larger pages or lease payloads
open additional connections automatically. Removing a connection's final subscriber
closes it.
Different tabs retain separate connections. Reconnection can refresh saved content,
but notifications and display messages are best effort; store anything that must
survive missed messages.

::: details Connection lifecycle

The sharing scope is one Alpine installation, subscription endpoint, and CSRF
context. Changing declarations renews authorization and reopens the connection;
compatible persisted layout islands retain ownership across navigation.

Groups also respect the 1 MiB authorization request limit and rebalance when
accepted or renewed leases grow. A lease that exceeds this limit by itself reports
an error through `$server.realtime` without sending an oversized request.

Transports own reconnection. The included Mercure adapter and custom WebSocket
example use bounded backoff and jitter. Connecting or reconnecting invalidates
refresh subscriptions. Duplicate message IDs are discarded in a bounded in-memory
cache. PHP actions are never automatically replayed.

:::

## Authorization leases

Interact checks current island authorization when granting or renewing subscriptions.
Keep protected access in `authorize()`; initial authorization alone is insufficient.

::: details Lease lifecycle and custom middleware scopes

The CSRF-protected subscription endpoint verifies separate session/scope-bound
leases. Leases last five minutes and renew after four minutes. Renewal constructs
fresh islands and runs setup, restoration, authorization, and subscription declarations;
it does not run mount, actions, update hooks, persistence, or rendering.

Leases neither authorize ordinary updates nor extend action snapshot expiry.
Permission changes take effect on reauthorization or grant expiry; immediate
revocation is not promised. Snapshot recovery may require remounting while a
provider connection is still active.

For protected routing scopes, connect `InteractController::update()` and
`InteractController::subscribe()` under the same middleware and `interactScope`.
Set the helper's `subscriptionEndpoint` with its custom `endpoint`. Signed identity
preserves the subscription endpoint through updates, lazy initialization, and nested
mounts; browser payloads cannot replace it. See [security](/security#application-middleware-remains-authoritative).

:::

<span id="other-providers"></span>
<span id="custom-providers"></span>
<span id="configure-mercure"></span>
<span id="provider-setup"></span>

See [Mercure setup](/guide/realtime-providers#mercure) or
[connect a WebSocket gateway](/guide/realtime-providers#custom-providers) to
change how messages reach subscribers.

## Demo and testing

The [chat demo](/demo#realtime) combines saved history, private notifications, text,
HTML, and progress in one application. Its page links the tested source and setup
instructions. See [contributing](/contributing) for the shared browser-test launcher.
