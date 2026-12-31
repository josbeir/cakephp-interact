<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Pagination;

use Interact\Attribute\Action;
use Interact\Attribute\Pagination;
use Interact\Attribute\Render;
use Interact\Pagination\CursorPaginationState;

/**
 * Exercise page-size edits independently of the simple listing and its render policy.
 */
#[Render(template: 'island/Pagination/mixed_paging')]
class EditableFeedIsland extends MixedPagingIsland
{
    #[Pagination(settings: ['limit' => 5], url: true, history: true, editableLimit: true)]
    public CursorPaginationState $feed;

    /**
     * Accept pending browser edits without querying either listing.
     */
    #[Action(render: false)]
    public function savePreferences(): void {}
}
