<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\Attribute\Action;
use Interact\Attribute\Prop;
use Interact\Attribute\Render;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\TemplateView;
use LogicException;
use Override;

use function Cake\Core\h;

/**
 * Exercises native view isolation, a custom Server alias and a nested inline child.
 * The prop named server belongs to the application even when the helper is present.
 */
#[Render(tag: 'article')]
class PanelIsland extends Island
{
    #[Prop]
    public string $server = 'Local';

    #[State(writable: true)]
    public string $draft = 'Initial';

    protected int $renders = 0;

    /**
     * Keep successful submissions renderless unless feedback needs clearing.
     */
    #[Action(render: false)]
    public function submit(string $draft): void
    {
        if ($draft === '') {
            $this->setErrors(['draft' => ['Empty draft']]);
        }

        $this->draft = $draft;
    }

    /**
     * Make repeated view data evaluation visible on each fresh request.
     *
     * @return array{summary: string}
     */
    #[Override]
    public function viewData(): array
    {
        return ['summary' => ++$this->renders . ' ' . $this->draft];
    }

    /**
     * Check both access paths and read view data after a nested mount.
     */
    public function render(CustomServerHelper $server, TemplateView $view): string
    {
        if ($server !== $view->Server || $view->get('host') !== null) {
            throw new LogicException('Incorrect view scope.');
        }

        $child = $view->Interact->render('QuickVote', key: 'child');
        $button = $view->Form->button('Submit', [
            'type' => 'button',
            '@click' => $server->raw()->submit($this->draft),
        ]);
        $message = $view->get('errors') === [] ? '' : 'Invalid draft';

        return $child . $button . $message . (string)h($view->get('server')) . ' ' . (string)h($view->get('summary'));
    }
}
