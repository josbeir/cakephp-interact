<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\Attribute\Action;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

/**
 * Attempts to expose a framework rendering hook to the browser.
 */
class InvalidActionIsland extends Island
{
    #[Action]
    public function render(ServerHelper $server): string
    {
        return '';
    }
}
