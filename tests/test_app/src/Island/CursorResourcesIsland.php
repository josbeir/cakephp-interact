<?php
declare(strict_types=1);

namespace TestApp\Island;

use Interact\Attribute\Pagination;
use Interact\Attribute\Render;
use Interact\Island;
use Interact\Pagination\CursorPaginationState;
use TestApp\Model\Table\ResourcesTable;

/**
 * Browse the same library using a native, URL-bound cursor instead of a page number.
 */
#[Render(template: 'island/resource_feed')]
class CursorResourcesIsland extends Island
{
    #[Pagination(
        settings: [
            'limit' => 5,
            'maxLimit' => 10,
            'order' => ['Resources.id' => 'asc'],
            'sortableFields' => ['title' => 'Resources.title'],
        ],
        url: true,
        history: true,
        editableLimit: true,
    )]
    public CursorPaginationState $paging;

    /**
     * Keep the query and rows local to each render.
     *
     * @return array<string, mixed>
     */
    public function viewData(): array
    {
        return ['resources' => $this->paginate($this->fetchTable(ResourcesTable::class)->find('matching'))];
    }
}
