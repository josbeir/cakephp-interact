<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Cake\Datasource\Paging\CursorPaginatedInterface;

/**
 * Preserve native cursor navigation when the island adds its link context.
 * Loaded only for CakePHP versions that provide cursor pagination.
 *
 * @extends Paginated<int>
 * @implements CursorPaginatedInterface<int, mixed>
 */
class CursorPaginated extends Paginated implements CursorPaginatedInterface
{
    /**
     * Return the native token for rows following the current selection.
     */
    public function nextCursor(): ?string
    {
        return isset($this->params['nextCursor']) ? (string)$this->params['nextCursor'] : null;
    }

    /**
     * Return the native token for rows preceding the current selection.
     */
    public function prevCursor(): ?string
    {
        return isset($this->params['prevCursor']) ? (string)$this->params['prevCursor'] : null;
    }
}
