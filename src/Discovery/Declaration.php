<?php
declare(strict_types=1);

namespace Interact\Discovery;

use InvalidArgumentException;

/**
 * Carries the resolved public name and rendering choice for one island class.
 *
 * These values are compiled from trusted server-side classes and optional Render
 * attributes; browser requests cannot supply template paths or root tags.
 */
readonly class Declaration
{
    /**
     * Retain one resolved name and view selection for rendering and child preservation.
     *
     * @throws InvalidArgumentException When a native file competes with an inline method.
     */
    public function __construct(
        public string $name,
        public ?string $template = null,
        public ?string $element = null,
        public string $tag = 'div',
        public ?InlineRender $inline = null,
    ) {
        if ($inline instanceof InlineRender && ($template !== null || $element !== null)) {
            throw new InvalidArgumentException('Cannot combine render() with an explicit template or element.');
        }
    }
}
