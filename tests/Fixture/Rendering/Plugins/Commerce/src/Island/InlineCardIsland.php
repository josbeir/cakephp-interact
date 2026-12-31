<?php
declare(strict_types=1);

namespace Commerce\Island;

use Interact\Island;
use Interact\View\Helper\ServerHelper;
use Interact\View\TemplateView;

/**
 * Resolves the owning plugin's element within an inline render on an unrelated host.
 */
class InlineCardIsland extends Island
{
    /**
     * Render an unqualified element using the same view as the injected helper.
     */
    public function render(ServerHelper $server, TemplateView $view): string
    {
        return $view->element('marker') . $server->sync();
    }
}
