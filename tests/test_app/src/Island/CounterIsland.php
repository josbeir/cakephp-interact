<?php
declare(strict_types=1);

namespace TestApp\Island;

use Interact\Attribute\Action;
use Interact\Attribute\Prop;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\Helper\ServerHelper;
use InvalidArgumentException;

use function Cake\Core\h;

/**
 * Demonstrates isolated mounts and typed action arguments using a server-owned counter.
 *
 * Initial values are mount props; the browser can change the count only through declared actions.
 */
class CounterIsland extends Island
{
    #[Prop]
    public string $label = 'Counter';

    #[Prop]
    public int $initial = 0;

    #[State]
    public int $count = 0;

    /**
     * Initialize this instance from its mount-only starting value.
     */
    public function mount(): void
    {
        $this->count = max(0, min(99, $this->initial));
    }

    /**
     * Accept a small set of typed increments without exposing direct state assignment.
     */
    #[Action]
    public function adjust(int $amount): void
    {
        if (!in_array($amount, [-1, 1, 5], true)) {
            throw new InvalidArgumentException('Choose an increment of -1, 1, or 5.');
        }

        $this->count = max(0, min(99, $this->count + $amount));
    }

    /**
     * Restore the starting value for this instance without affecting its neighbor.
     */
    #[Action]
    public function reset(): void
    {
        $this->mount();
    }

    /**
     * Render this mount's label, accepted value and typed adjustment controls.
     */
    public function render(ServerHelper $server): string
    {
        $label = (string)h($this->label);

        return <<<HTML
            <section class="counter" aria-label="{$label}">
                <div class="counter-heading">
                    <h3>{$label}</h3>
                    <span class="quiet">Starts at {$this->initial}</span>
                </div>
                <p class="counter-value" aria-live="polite" aria-atomic="true">
                    <span class="sr-only">Count: </span>{$this->count}
                </p>
                <div class="button-row">
                    <button
                        type="button"
                        @click="{$server->call('adjust', -1)}"
                        aria-label="Decrease by one"
                    >−1</button>
                    <button
                        type="button"
                        @click="{$server->call('adjust', 1)}"
                        aria-label="Increase by one"
                    >+1</button>
                    <button type="button" class="button-primary" @click="{$server->call('adjust', 5)}">
                        Add five
                    </button>
                    <button type="button" class="button-text" @click="{$server->call('reset')}">
                        Reset
                    </button>
                </div>
                <p class="field-hint">A server-owned value, bounded between 0 and 99.</p>
                <p class="request-error" role="alert" x-text="{$server->error} ? {$server->error}.message : ''"></p>
            </section>
            HTML;
    }
}
