<?php
declare(strict_types=1);

/**
 * @var \Interact\View\TemplateView $this
 * @var \Interact\Pagination\Paginated $numbered
 * @var \Interact\Pagination\CursorPaginated $stream
 */
?>
<nav aria-label="Simple pages">
    <?php $this->Paginator->setPaginated($numbered); ?>
    <?= $this->Paginator->next('Next page') ?>
</nav>
<nav aria-label="Cursor pages">
    <?php $this->Paginator->setPaginated($stream); ?>
    <?= $this->Paginator->next('Next batch') ?>
</nav>
