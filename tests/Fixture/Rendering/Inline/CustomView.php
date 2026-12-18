<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\View\TemplateView;
use Override;

/**
 * Installs an application helper through CakePHP's normal alias registration.
 *
 * @property \Interact\Test\Fixture\Rendering\Inline\CustomServerHelper $Server
 */
class CustomView extends TemplateView
{
    /**
     * Replace only the expression helper.
     */
    #[Override]
    public function initialize(): void
    {
        parent::initialize();
        $this->addHelper('Server', ['className' => CustomServerHelper::class]);
    }
}
