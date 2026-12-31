<?php
declare(strict_types=1);

/**
 * @var \Interact\View\TemplateView $this
 * @var bool $supportsCursor
 */
$this->assign('title', 'Previous and next links · Interact');
?>
<header class="page-intro compact">
    <h1>Browse without counting rows</h1>
    <p>Follow the next link and check the address bar. Use Back to return to the same selection.</p>
</header>
<section aria-label="Simple pagination">
    <h2>Simple pagination</h2>
    <?= $this->Interact->render('SimpleResources', urlPrefix: 'simple') ?>
</section>
<?php if ($supportsCursor): ?>
    <section aria-label="Cursor pagination">
        <h2>Cursor pagination</h2>
        <?= $this->Interact->render('CursorResources', urlPrefix: 'feed') ?>
    </section>
<?php endif;
