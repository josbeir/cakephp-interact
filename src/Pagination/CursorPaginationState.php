<?php
declare(strict_types=1);

namespace Interact\Pagination;

/**
 * Holds the current position in a keyset listing. CakePHP owns cursor validation.
 * An empty string represents the first page in state and URL bindings.
 */
class CursorPaginationState implements PaginationStateInterface
{
    /**
     * Initialize a fresh selection without retaining query settings or result rows.
     */
    public function __construct(
        public string $cursor = '',
        public string $sort = '',
        public string $direction = 'asc',
        public int $limit = 20,
    ) {}

    /**
     * Clear the position when the application changes its filters.
     */
    public function reset(): void
    {
        $this->cursor = '';
    }
}
