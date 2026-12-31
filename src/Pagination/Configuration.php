<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Cake\Core\App;
use Cake\Datasource\Paging\CursorPaginator;
use Cake\Datasource\Paging\NumericPaginator;
use Interact\Discovery\Definition;
use Interact\Island;
use InvalidArgumentException;
use ReflectionClass;

/**
 * Validates explicit paging capabilities and resolves application-owned native paginator configuration.
 * Client values cannot select fields, paginator implementations, or query scopes.
 */
class Configuration
{
    /**
     * Bind compiled declarations and the URL fields explicitly restored for this request.
     *
     * @param list<string> $restored Validated history paths, including unchanged positions.
     */
    public function __construct(protected readonly Definition $definition, protected readonly array $restored = []) {}

    /**
     * History can restore the same row boundary with a different page size.
     */
    public function restoresCursor(PaginationProperty $property): bool
    {
        return in_array($property->name . '.cursor', $this->restored, true);
    }

    /**
     * Resolve native paginator aliases from trusted settings.
     *
     * @param array<string, mixed> $settings Application-owned configuration only.
     */
    public function paginator(array $settings): NumericPaginator
    {
        if (!isset($settings['className'])) {
            return new NumericPaginator();
        }

        /** @var mixed $name */
        $name = $settings['className'];
        $class = is_string($name) ? App::className($name, 'Datasource/Paging', 'Paginator') : null;
        if ($class === null || !is_a($class, NumericPaginator::class, true)) {
            throw new InvalidArgumentException('Unsupported island paginator.');
        }

        return new ReflectionClass($class)->newInstance();
    }

    /**
     * Match the native paginator to the position field compiled for this listing.
     *
     * @param array<string, mixed> $settings
     */
    public function forState(PaginationStateInterface $state, array $settings): NumericPaginator
    {
        $cursor = $state instanceof CursorPaginationState;
        if ($cursor) {
            if (!class_exists(CursorPaginator::class)) {
                throw new InvalidArgumentException('Cursor pagination requires CakePHP 5.5 or later.');
            }

            $settings['className'] ??= 'Cursor';
        }

        $paginator = $this->paginator($settings);
        $usesCursor = $paginator instanceof CursorPaginator;
        if ($usesCursor !== $cursor) {
            throw new InvalidArgumentException(
                'Use CursorPaginationState with CursorPaginator and PaginationState with numeric or simple pagination.',
            );
        }

        return $paginator;
    }

    /**
     * Select the sole declaration or require an explicitly owned state for multiple listings.
     */
    public function select(Island $island, ?PaginationStateInterface $paging): PaginationProperty
    {
        $properties = $this->definition->paginations();
        if (!$paging instanceof PaginationStateInterface && count($properties) === 1) {
            return array_first($properties);
        }

        foreach ($properties as $property) {
            if ($property->state($island) === $paging) {
                return $property;
            }
        }

        throw new InvalidArgumentException(
            'Pass the declared paging property to paginate() when an island has multiple listings.',
        );
    }
}
