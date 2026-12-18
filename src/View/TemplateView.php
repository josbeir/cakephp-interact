<?php
declare(strict_types=1);

namespace Interact\View;

use Cake\View\View;
use Closure;
use Interact\Discovery\Declaration;
use Interact\Discovery\Definition;
use Interact\Island;
use Interact\Pagination\Paginated;
use Interact\View\Helper\PaginatorHelper;
use Interact\View\Helper\ServerHelper;
use LogicException;
use Override;

/**
 * Renders native templates, elements and inline HTML within an explicit island variable scope.
 *
 * Each render receives declared state, props, validation feedback, and computed data.
 * Controller variables are not inherited; the previous view scope is restored on failure.
 *
 * Subclasses selected through view.className retain CakePHP's native constructor signature.
 *
 * @property \Interact\View\Helper\InteractHelper $Interact
 * @property \Interact\View\Helper\PaginatorHelper $Paginator
 * @property \Interact\View\Helper\ServerHelper $Server
 */
class TemplateView extends View
{
    /**
     * Keep native form constraints without FormHelper's inline JavaScript validation handlers.
     */
    #[Override]
    public function initialize(): void
    {
        parent::initialize();
        $this->addHelper('Form', ['autoSetCustomValidity' => false]);
        $this->addHelper('Server', ['className' => ServerHelper::class]);
        $this->addHelper('Paginator', ['className' => PaginatorHelper::class]);
    }

    /**
     * Render with island-owned variables, restoring the previous view scope even after a failure.
     *
     * @param array<string, mixed> $data Complete variables for this island render only.
     */
    public function island(Declaration $declaration, array $data): string
    {
        $target =
            $declaration->element
                ?? $declaration->template
                ?? throw new LogicException('Compile the island declaration before rendering an inferred template.');
        [$plugin] = $this->pluginSplit($target, false);

        return $this->inScope($plugin, $data, fn(): string => $declaration->element === null
            ? $this->_render($this->_getTemplateFileName($target), $data)
            : $this->element($target, $data));
    }

    /**
     * Invoke the inline hook with the island owner's plugin and configured view helpers.
     *
     * @param array<string, mixed> $data Complete variables for this island render only.
     */
    public function inline(Definition $definition, Island $island, array $data): string
    {
        $inline = $definition->declaration->inline ?? throw new LogicException('Expected an inline island.');

        return $this->inScope($definition->plugin, $data, fn(): string => $inline->render($island, $this));
    }

    /**
     * Restore the owning view and pagination scope after nested renders and failures.
     *
     * @param array<string, mixed> $data Variables owned by this render.
     * @param Closure(): string $render Content without the runtime-owned root.
     */
    protected function inScope(?string $plugin, array $data, Closure $render): string
    {
        $helper = $this->loadHelper('Paginator');
        if (!$helper instanceof PaginatorHelper) {
            throw new LogicException('Island Paginator helpers must extend Interact\\View\\Helper\\PaginatorHelper.');
        }

        $previous = [
            $this->viewVars,
            $this->templatePath,
            $this->subDir,
            $this->plugin,
            $this->_current,
            $this->_currentType,
        ];
        $this->plugin = $plugin;
        $this->templatePath = '';
        $this->subDir = '';
        $this->_currentType = static::TYPE_TEMPLATE;
        $this->viewVars = $data;
        $results = [];
        /** @var mixed $value */
        foreach ($data as $value) {
            if (!$value instanceof Paginated) {
                continue;
            }

            $results[] = $value;
        }

        $restore = $helper->islandScope(count($results) === 1 ? $results[0] : null);
        try {
            return $render()
                . implode('', array_map(static fn(Paginated $result): string => $result->links->markup(), $results));
        } finally {
            $restore();
            [$this->viewVars, $this->templatePath, $this->subDir, $this->plugin, $this->_current, $this->_currentType] =
                $previous;
        }
    }
}
