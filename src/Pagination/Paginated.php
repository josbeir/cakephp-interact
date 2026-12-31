<?php
declare(strict_types=1);

namespace Interact\Pagination;

use ArrayIterator;
use Cake\Datasource\Paging\PaginatedInterface;
use Cake\Datasource\Paging\PaginatedResultSet;

/**
 * Keeps native CakePHP results alongside request-local link generation context.
 *
 * Templates can iterate and inspect this result normally. Neither rows nor link
 * bookkeeping enter the island snapshot.
 *
 * @template TKey of array-key
 * @extends \Cake\Datasource\Paging\PaginatedResultSet<TKey, mixed>
 */
class Paginated extends PaginatedResultSet
{
    /**
     * Preserve the native result contract while identifying its explicitly declared paging fields.
     *
     * @param \Cake\Datasource\Paging\PaginatedInterface<TKey, mixed> $result Native paginated results.
     * @param list<string> $fields Conventional browser-controlled paging names.
     */
    public function __construct(
        PaginatedInterface $result,
        public readonly Links $links,
        public readonly array $fields,
        array $parameters = [],
        public readonly string $property = '',
    ) {
        $items = $result->items();
        parent::__construct(
            is_array($items) ? new ArrayIterator($items) : $items,
            $parameters + $result->pagingParams(),
        );
    }
}
