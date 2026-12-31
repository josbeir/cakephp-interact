<?php
declare(strict_types=1);

namespace Interact\Runtime;

use Interact\Discovery\Definition;
use Interact\Island;
use Interact\Rendering\InlineRendererInterface;
use Interact\Rendering\RendererInterface;
use LogicException;

/**
 * Protects the state already exported for signing when a renderer can access the live island.
 * Checking file selections here avoids publishing uploads or touching storage a second time.
 */
class InlineContent
{
    /**
     * Reuse the request's rendering and state services.
     */
    public function __construct(protected RendererInterface $renderer, protected State $state) {}

    /**
     * Reject output that would disagree with the previously exported response.
     *
     * @param array<string, mixed> $scope Prepared template variables, including computed values.
     * @param array<string, mixed> $values Exported props, state and staged files.
     * @throws LogicException When inline rendering is unavailable or mutates island data.
     */
    public function render(Island $island, Definition $definition, array $scope, array $values): string
    {
        if (!$this->renderer instanceof InlineRendererInterface) {
            throw new LogicException('This renderer does not support inline islands.');
        }

        $events = $island->events();
        $html = $this->renderer->inline($definition, $island, $scope);
        $current = $this->state->export($island, $definition);
        foreach ($definition->uploads as $name => $property) {
            $files = $property->files($island);
            $current[$name] = $property->multiple ? $files : $files[0] ?? null;
        }

        if ($values !== $current || $scope['errors'] !== $island->errors() || $events !== $island->events()) {
            throw new LogicException('Island render() cannot change props, state, uploads, errors or events.');
        }

        return $html;
    }
}
