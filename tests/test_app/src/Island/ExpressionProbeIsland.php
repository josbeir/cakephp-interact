<?php
declare(strict_types=1);

namespace TestApp\Island;

use Interact\Attribute\Action;
use Interact\Attribute\State;
use Interact\Island;
use Interact\View\Helper\ServerHelper;
use Interact\View\TemplateView;

/**
 * Checks the complete PHP, HTML, Alpine and request round trip on the form fixture page.
 * Comparing the decoded values in PHP catches double escaping and CSP parser differences.
 */
class ExpressionProbeIsland extends Island
{
    protected const array SAMPLE = [
        'label' => '"\'><em id="unexpected-markup">Résumé &amp; ☕</em>',
        'controls' => "\x08\f\n\\b\\f",
        'values' => [1.25e-8, -2, false, 0, '0', null, ''],
    ];

    #[State]
    public int $matches = 0;

    /**
     * Count exact matches from either HTML authoring path.
     *
     * @param array<string, mixed> $sample Values received from the evaluated expression.
     */
    #[Action]
    public function compare(array $sample): void
    {
        if ($sample === static::SAMPLE) {
            $this->matches++;
        }
    }

    /**
     * Render identical calls through direct interpolation and native attribute escaping.
     */
    public function render(ServerHelper $server, TemplateView $view): string
    {
        $call = $server->call('compare', static::SAMPLE);
        $button = $view->Form->button('Helper expression', [
            'type' => 'button',
            '@click' => $server->raw()->call('compare', static::SAMPLE),
        ]);

        return <<<HTML
            <section aria-label="Expression encoding">
                <button type="button" @click="{$call}">Inline expression</button>
                {$button}
                <output>{$this->matches}</output>
            </section>
            HTML;
    }
}
