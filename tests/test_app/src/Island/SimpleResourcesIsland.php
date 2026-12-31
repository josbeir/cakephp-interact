<?php
declare(strict_types=1);

namespace TestApp\Island;

use Interact\Attribute\Pagination;
use Interact\Attribute\Render;
use Interact\Island;
use Interact\Pagination\PaginationState;
use TestApp\Model\Table\ResourcesTable;

/**
 * Browse the library with page numbers and previous/next links, skipping the count query.
 */
#[Render(template: 'island/resource_feed')]
class SimpleResourcesIsland extends Island
{
    #[Pagination(
        settings: ['className' => 'Simple', 'limit' => 5, 'order' => ['Resources.id' => 'asc']],
        url: true,
        history: true,
    )]
    public PaginationState $paging;

    /**
     * Fetch only the current slice of the demo library.
     *
     * @return array<string, mixed>
     */
    public function viewData(): array
    {
        return ['resources' => $this->paginate($this->fetchTable(ResourcesTable::class)->find('matching'))];
    }
}
