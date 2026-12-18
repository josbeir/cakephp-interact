<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Cake\View\View;
use Interact\Island;
use Interact\View\Helper\ServerHelper;

/**
 * Requests an ordinary view instead of the isolated template view contract.
 */
class InvalidSignatureIsland extends Island
{
    public function render(ServerHelper $server, View $view): string
    {
        return '';
    }
}
