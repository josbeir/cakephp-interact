<?php
declare(strict_types=1);

namespace Interact\View\Helper;

use Cake\View\Helper;
use Interact\Runtime\UpdateRequest;
use Interact\Runtime\Values;
use InvalidArgumentException;

use function Cake\Core\h;

/**
 * Builds Alpine expressions for the nearest island's browser bridge.
 *
 * Output is escaped for quoted HTML attributes. Use raw() when passing the expression
 * to a CakePHP helper that escapes its own attributes. No actions run during rendering.
 *
 * @extends \Cake\View\Helper<\Cake\View\View>
 */
class ServerHelper extends Helper
{
    protected bool $escape = true;

    public string $busy {
        get => '$server.busy';
    }

    public string $dirty {
        get => '$server.dirty';
    }

    public string $paused {
        get => '$server.paused';
    }

    public string $state {
        get => '$server.state';
    }

    public string $errors {
        get => '$server.errors';
    }

    public string $error {
        get => '$server.error';
    }

    /**
     * Return a copy for consumers such as FormHelper that apply HTML escaping themselves.
     */
    public function raw(): static
    {
        $copy = clone $this;
        $copy->escape = false;

        return $copy;
    }

    /**
     * Generate an action call with positional, JSON-compatible argument values.
     *
     * @throws InvalidArgumentException When arguments cannot be transported.
     * @throws \JsonException When strings contain invalid UTF-8.
     */
    public function call(string $action, mixed ...$args): string
    {
        return $this->expression('call', [$action, ...$args]);
    }

    /**
     * Request synchronization without an action.
     */
    public function sync(): string
    {
        return $this->expression('sync', []);
    }

    /**
     * Match queued or active work. An omitted target matches all requests, null matches sync.
     *
     * @param array{action?: string|null, args?: list<mixed>}|string|null $target Request selector.
     */
    public function pending(array|string|null $target = null, mixed ...$args): string
    {
        return $this->expression('pending', func_num_args() === 0 ? [] : [$target, ...$args]);
    }

    /**
     * Match continuously pending work after the configured delay or an explicit delay in milliseconds.
     *
     * @param array{action?: string|null, args?: list<mixed>, delay?: int}|string|null $target Request selector.
     */
    public function loading(array|string|null $target = null, mixed ...$args): string
    {
        return $this->expression('loading', func_num_args() === 0 ? [] : [$target, ...$args]);
    }

    /**
     * Keep bridge methods fixed and encode all application values as literal data.
     *
     * @param array<array-key, mixed> $arguments Positional values, including the action or selector.
     */
    protected function expression(string $method, array $arguments): string
    {
        if (!array_is_list($arguments) || count($arguments) > UpdateRequest::MAX_ARGUMENTS + 1) {
            throw new InvalidArgumentException(sprintf(
                'Use at most %d positional action arguments.',
                UpdateRequest::MAX_ARGUMENTS,
            ));
        }

        $values = [];
        /** @var mixed $argument */
        foreach ($arguments as $argument) {
            Values::validate($argument);
            $values[] = $this->literal($argument);
        }

        $expression = '$server.' . $method . '(' . implode(', ', $values) . ')';

        return $this->escape ? (string)h($expression) : $expression;
    }

    /**
     * Emit JSON literals compatible with both standard Alpine and the CSP expression parser.
     */
    protected function literal(mixed $value): string
    {
        if (is_array($value)) {
            $list = array_is_list($value);
            $items = [];
            /** @var mixed $item */
            foreach ($value as $key => $item) {
                $items[] = ($list ? '' : $this->literal((string)$key) . ':') . $this->literal($item);
            }

            return $list ? '[' . implode(',', $items) . ']' : '{' . implode(',', $items) . '}';
        }

        $json = json_encode($value, JSON_THROW_ON_ERROR);
        if (is_string($value)) {
            // CSP recognizes Unicode escapes but not JSON's backspace and form-feed escapes.
            return strtr($json, ['\\\\' => '\\\\', '\\b' => '\\u0008', '\\f' => '\\u000c']);
        }

        if (is_float($value) && str_contains($json, 'e-')) {
            // Alpine CSP reads decimal numbers without exponent notation.
            [$mantissa, $exponent] = explode('e-', $json);
            $digits = str_replace(['-', '.'], '', $mantissa);

            return ($value < 0 ? '-' : '') . '0.' . str_repeat('0', max(0, (int)$exponent - 1)) . $digits;
        }

        return $json;
    }
}
