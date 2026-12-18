<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\View\Helper\ServerHelper;

/**
 * Adds an application shortcut that retains the helper's selected escaping mode.
 */
class CustomServerHelper extends ServerHelper
{
    /**
     * Target the fixture's submit action with the current draft.
     */
    public function submit(string $draft): string
    {
        return $this->call('submit', $draft);
    }
}
