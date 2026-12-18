<?php
declare(strict_types=1);

namespace Interact\Discovery;

use Interact\Attribute\Action;
use Interact\Island;
use Interact\View\Helper\ServerHelper;
use Interact\View\TemplateView;
use InvalidArgumentException;
use LogicException;
use ReflectionMethod;
use ReflectionParameter;

/**
 * Compiles the reserved render hook once and binds it only to the current authorized island.
 *
 * Applications may request a ServerHelper subclass configured on their island view.
 */
readonly class InlineRender
{
    /**
     * @var class-string<ServerHelper> Expected application helper type.
     */
    protected string $helper;

    protected bool $withView;

    /**
     * Reject invalid signatures before running any island code.
     *
     * @throws InvalidArgumentException When the method cannot be used as an inline renderer.
     */
    public function __construct(protected ReflectionMethod $method)
    {
        $parameters = $method->getParameters();
        $helper = (string)($parameters[0] ?? null)?->getType();
        $this->withView = isset($parameters[1]);
        if (
            !$method->isPublic()
            || $method->isStatic()
            || $method->returnsReference()
            || $method->isVariadic()
            || $method->getAttributes(Action::class) !== []
            || (string)$method->getReturnType() !== 'string'
            || !is_a($helper, ServerHelper::class, true)
            || count($parameters) > 2
            || $this->withView
            && (string)$parameters[1]->getType() !== TemplateView::class
            || array_any($parameters, static fn(ReflectionParameter $parameter): bool => $parameter->isPassedByReference())
        ) {
            throw new InvalidArgumentException(sprintf(
                '%s::render() must be a public instance method returning string. '
                    . 'Accept ServerHelper and optionally TemplateView, without #[Action].',
                $method->getDeclaringClass()->getName(),
            ));
        }

        $this->helper = $helper;
    }

    /**
     * Use the same configured helper instance as a native template in this view.
     *
     * @throws LogicException When the configured helper cannot satisfy this island.
     */
    public function render(Island $island, TemplateView $view): string
    {
        $server = $view->loadHelper('Server');
        if (!$server instanceof $this->helper) {
            throw new LogicException(sprintf(
                'The Server helper on the island view must be an instance of %s.',
                $this->helper,
            ));
        }

        /** @var \Closure(ServerHelper, TemplateView=): string $render */
        $render = $this->method->getClosure($island);

        return $this->withView ? $render($server, $view) : $render($server);
    }
}
