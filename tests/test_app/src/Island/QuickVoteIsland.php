<?php
declare(strict_types=1);

namespace TestApp\Island;

use Interact\Attribute\Action;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

/**
 * Keeps a single visitor's answer in the island without storing votes or loading a template.
 */
class QuickVoteIsland extends Island
{
    #[State]
    public ?bool $helpful = null;

    /**
     * Replace the previous answer for this mount only.
     */
    #[Action]
    public function vote(bool $helpful): void
    {
        $this->helpful = $helpful;
    }

    /**
     * Render both choices and announce the answer accepted by PHP.
     */
    public function render(ServerHelper $server): string
    {
        $result = match ($this->helpful) {
            true => 'You chose yes.',
            false => 'You chose no.',
            null => 'Your answer resets on reload.',
        };

        return <<<HTML
            <section class="demo-card" aria-label="Quick vote">
                <div class="card-heading">
                    <div>
                        <p class="eyebrow">09 / Inline rendering</p>
                        <h2>Was this helpful?</h2>
                    </div>
                    <span class="capability">Single file</span>
                </div>
                <div class="button-row">
                    <button
                        type="button"
                        @click="{$server->call('vote', true)}"
                        :disabled="{$server->pending('vote')}"
                        :aria-pressed="{$server->state}.helpful === true"
                    >Yes</button>
                    <button
                        type="button"
                        @click="{$server->call('vote', false)}"
                        :disabled="{$server->pending('vote')}"
                        :aria-pressed="{$server->state}.helpful === false"
                    >No</button>
                    <span x-show="{$server->loading('vote')}" x-cloak>Updating…</span>
                </div>
                <p role="status">{$result}</p>
                <p role="alert" x-text="{$server->error} ? {$server->error}.message : ''"></p>
            </section>
            HTML;
    }
}
