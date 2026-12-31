<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\Attribute\Render;

/**
 * Combines an inherited inline hook with an explicit native target.
 */
#[Render(element: 'card')]
class ConflictingIsland extends PanelIsland {}
