<?php
declare(strict_types=1);

namespace Interact\Pagination;

/**
 * Exposes the controls shared by numbered and cursor listings.
 * Only Interact's declared state types participate in snapshot transport.
 */
interface PaginationStateInterface
{
    public string $sort { get; set; }

    public string $direction { get; set; }

    public int $limit { get; set; }

    /**
     * Return to the start of the listing while preserving sorting and page size.
     */
    public function reset(): void;
}
