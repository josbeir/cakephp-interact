<?php
declare(strict_types=1);

namespace Cake\Datasource\Paging;

/**
 * Describe CakePHP 5.5's optional cursor API for Mago when the installed framework is 5.4.
 * This directory is outside Composer's autoload paths.
 */
class CursorPaginator extends NumericPaginator {}

/**
 * Native navigation contract used by PaginatorHelper on CakePHP 5.5 and later.
 *
 * @template TKey
 * @template-covariant TValue
 * @extends PaginatedInterface<TKey, TValue>
 */
interface CursorPaginatedInterface extends PaginatedInterface
{
    public function nextCursor(): ?string;

    public function prevCursor(): ?string;
}
