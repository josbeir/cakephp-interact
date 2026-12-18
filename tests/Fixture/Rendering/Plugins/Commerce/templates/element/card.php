<?php
declare(strict_types=1);
/**
 * @var \Interact\View\TemplateView $this
 * @var int $count
 */
?>
<p>Plugin element: <?= (string)$count ?></p>
<button type="button" @click="<?= $this->Server->call('increment') ?>">Add one</button>
