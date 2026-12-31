<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Interact\Attribute\Pagination;
use InvalidArgumentException;

/**
 * Defines the closed scalar schema for one independently owned paging selection.
 *
 * Defaults are compiled from server declarations. Restored snapshots and browser edits
 * must match the same field set and strict scalar types before application code runs.
 */
readonly class Selection
{
    /**
     * @var array{page?: int, cursor?: string, sort: string, direction: string, limit: int} Native request defaults.
     */
    public array $defaults;

    /**
     * Compile typed defaults while keeping page-size configuration in native settings.
     */
    public function __construct(protected Pagination $declaration, public bool $cursor = false)
    {
        $allowed = $cursor ? ['sort', 'direction'] : ['page', 'sort', 'direction'];
        if (array_diff(array_keys($declaration->defaults), $allowed) !== []) {
            throw new InvalidArgumentException('Unsupported default for this pagination state.');
        }

        $position = $cursor ? ['cursor' => ''] : ['page' => 1];
        $defaults = $declaration->defaults + $position + ['sort' => '', 'direction' => 'asc'];
        $this->defaults = $this->normalize($defaults, $declaration->settings['limit'] ?? 20);
    }

    /**
     * Expose only enabled browser-controlled fields and their immutable defaults.
     *
     * @return array<string, int|string>
     */
    public function fields(): array
    {
        return $this->declaration->editableLimit ? $this->defaults : array_diff_key($this->defaults, ['limit' => true]);
    }

    /**
     * Decode an exact scalar selection without object deserialization or PHP coercion.
     *
     * @return array{page?: int, cursor?: string, sort: string, direction: string, limit: int}
     */
    public function decode(mixed $value): array
    {
        $fields = $this->fields();
        if (!is_array($value) || array_diff_key($value, $fields) !== [] || array_diff_key($fields, $value) !== []) {
            throw new InvalidArgumentException('Pagination state requires exactly its declared scalar fields.');
        }

        return $this->normalize($value, $this->declaration->editableLimit ? $value['limit'] : $this->defaults['limit']);
    }

    /**
     * Validate the position and shared controls without coercing browser values.
     *
     * @param array<array-key, mixed> $values
     * @return array{page?: int, cursor?: string, sort: string, direction: string, limit: int}
     */
    protected function normalize(array $values, mixed $limit): array
    {
        $position = $this->cursor
            ? ['cursor' => $this->text($values['cursor'])]
            : ['page' => $this->integer($values['page'], 'page')];

        return $position
            + [
                'sort' => $this->text($values['sort']),
                'direction' => $this->text($values['direction']),
                'limit' => $this->integer($limit, 'limit'),
            ];
    }

    /**
     * Require integers that retain their exact value across the browser boundary.
     */
    protected function integer(mixed $value, string $name): int
    {
        if (!is_int($value) || abs($value) > 9_007_199_254_740_991) {
            throw new InvalidArgumentException(sprintf(
                'Invalid pagination %s: expected a browser-safe integer.',
                $name,
            ));
        }

        return $value;
    }

    /**
     * Preserve strict text values, including an empty sort key for configured ordering.
     */
    protected function text(mixed $value): string
    {
        if (!is_string($value)) {
            throw new InvalidArgumentException('Pagination cursor, sort and direction require strings.');
        }

        return $value;
    }
}
