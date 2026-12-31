<?php
declare(strict_types=1);

namespace TestApp\Island;

use Cake\I18n\DateTime;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

use function Cake\Core\h;

/**
 * Demonstrates polling computed server data without transporting it as island state.
 *
 * Every refresh uses the normal render lifecycle; the browser owns only the optional
 * auto-refresh preference, and this example performs no persistence.
 */
class ServerClockIsland extends Island
{
    /**
     * Compute both time representations from the same instant on each refresh.
     */
    public function render(ServerHelper $server): string
    {
        $now = new DateTime();
        $timestamp = (string)h($now->format(DATE_ATOM));
        $time = (string)h($now->format('H:i:s'));

        return <<<HTML
            <section
                class="demo-card polling-card"
                aria-label="Server clock"
                x-data="{ autoRefresh: true }"
                x-interact:poll.5s="autoRefresh && {$server->sync()}"
            >
                <div class="card-heading">
                    <div>
                        <p class="eyebrow">05 / Automatic refresh</p>
                        <h2>Server polling</h2>
                    </div>
                    <span class="capability">Polling</span>
                </div>
                <p class="card-description">
                    The clock refreshes every five seconds. Pause it to request updates manually.
                </p>
                <time class="polling-time" datetime="{$timestamp}">{$time}</time>
                <div class="polling-controls">
                    <label class="checkbox-label">
                        <input type="checkbox" x-model="autoRefresh" checked>
                        Automatically refresh the clock
                    </label>
                    <button type="button" @click="{$server->sync()}" :disabled="{$server->pending()}">
                        Refresh clock now
                    </button>
                </div>
                <p class="quiet">Hidden tabs pause polling automatically.</p>
                <p class="request-error" role="alert" x-text="{$server->error} ? {$server->error}.message : ''"></p>
            </section>
            HTML;
    }
}
