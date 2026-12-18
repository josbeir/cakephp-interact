<?php
declare(strict_types=1);

namespace Interact\Rendering;

use Interact\Discovery\Definition;
use Interact\Island;

/**
 * Supplies the current island to renderers that support class-defined HTML.
 * File-only renderers can continue using RendererInterface unchanged.
 */
interface InlineRendererInterface
{
    /**
     * Render the authorized instance inside its isolated view scope.
     *
     * @param array<string, mixed> $data Same values as a file template on mount and update.
     */
    public function inline(Definition $definition, Island $island, array $data): string;
}
