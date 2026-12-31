<?php
declare(strict_types=1);

use Interact\Pagination\CursorPaginationState;
use function Cake\Core\h;

/**
 * @var \Interact\View\TemplateView $this
 * @var \Interact\Pagination\PaginationState|\Interact\Pagination\CursorPaginationState $paging
 * @var \Cake\Datasource\Paging\PaginatedInterface<int, \Cake\Datasource\EntityInterface> $resources
 */
?>
<div class="demo-card">
    <?php if ($paging instanceof CursorPaginationState): ?>
        <?= $this->Form->control('size', [
            'label' => 'Resources per page',
            'options' => [5 => '5', 10 => '10'],
            'value' => $paging->limit,
            'x-interact:model.live' => 'paging.limit',
        ]) ?>
        <?= $this->Paginator->sort('title', 'Sort by title') ?>
    <?php endif; ?>
    <ul aria-label="Resources">
        <?php foreach ($resources as $resource): ?>
            <li>#<?= (int)$resource->get('id') ?> <?= (string)h($resource->get('title')) ?></li>
        <?php endforeach; ?>
    </ul>
    <nav aria-label="Resource pages">
        <ul>
            <?= $this->Paginator->prev('Previous') ?>
            <?= $this->Paginator->next('Next') ?>
        </ul>
    </nav>
</div>
