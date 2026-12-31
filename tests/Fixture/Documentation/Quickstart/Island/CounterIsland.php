<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Documentation\Quickstart\Island;

use Interact\Attribute\Action;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

/**
 * Keeps the quickstart counter executable in public testing examples.
 * Only the declared increment action can change its transported count.
 */
class CounterIsland extends Island
{
    #[State]
    public int $count = 0;

    /**
     * Increment the count without accepting arbitrary browser state writes.
     */
    #[Action]
    public function increment(): void
    {
        $this->count++;
    }

    /**
     * Show the current count and disable the button during an update.
     */
    public function render(ServerHelper $server): string
    {
        return <<<HTML
            <p aria-live="polite">Count: {$this->count}</p>
            <button type="button" @click="{$server->call('increment')}" :disabled="{$server->busy}">
                Add one
            </button>
            HTML;
    }
}
