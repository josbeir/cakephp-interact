<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Pagination;

use Interact\Attribute\Pagination;
use Interact\Attribute\Render;
use Interact\Island;
use Interact\Pagination\CursorPaginationState;
use Interact\Pagination\PaginationState;
use TestApp\Model\Table\ResourcesTable;

/**
 * Exercises two different position types with independent URL and snapshot ownership.
 */
#[Render(template: 'island/Pagination/mixed_paging')]
class MixedPagingIsland extends Island
{
    #[Pagination(settings: ['className' => 'Simple'], url: ['page' => 'p'])]
    public PaginationState $pages;

    #[Pagination(settings: ['limit' => 5], url: ['cursor' => 'after'], history: ['cursor'])]
    public CursorPaginationState $feed;

    /**
     * Exercise both helper contracts on separate slices of the same table.
     *
     * @return array<string, mixed>
     */
    public function viewData(): array
    {
        $table = $this->fetchTable(ResourcesTable::class);

        return [
            'numbered' => $this->paginate($table, paging: $this->pages),
            'stream' => $this->paginate($table, ['order' => ['Resources.id' => 'asc']], $this->feed),
        ];
    }
}
