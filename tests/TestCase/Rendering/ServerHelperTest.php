<?php
declare(strict_types=1);

namespace Interact\Test\TestCase\Rendering;

use Interact\Test\Fixture\Rendering\Inline\CustomView;
use Interact\View\TemplateView;
use InvalidArgumentException;
use JsonException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use stdClass;

use function Cake\Core\h;

/**
 * Checks the PHP expression builder independently of the action registry.
 * Raw strings are for consumers that escape HTML attributes themselves.
 */
class ServerHelperTest extends TestCase
{
    public function testEscapingIsLocalToEachBuilderAndSurvivesApplicationOverrides(): void
    {
        $view = new CustomView();
        $value = '"A" &amp; <B>';
        $expression = '$server.call("submit", "\"A\" &amp; <B>")';
        $this->assertSame($expression, $view->Server->raw()->submit($value));
        $this->assertSame(h($expression), $view->Server->submit($value));
        $this->assertStringContainsString(
            '@click="' . (string)h($expression) . '"',
            $view->Form->button('Save', ['@click' => $view->Server->raw()->submit($value)]),
        );
    }

    public function testTargetsPreserveTheDifferenceBetweenAllWorkAndSync(): void
    {
        $server = new TemplateView()->Server;
        $this->assertSame('$server.sync()', $server->sync());
        $this->assertSame('$server.pending()', $server->pending());
        $this->assertSame('$server.pending(null)', $server->pending(null));
        $this->assertSame('$server.loading()', $server->loading());
        $this->assertSame('$server.loading(null)', $server->loading(null));
        $this->assertSame('$server.pending(&quot;remove&quot;, 42)', $server->pending('remove', 42));
        $this->assertSame('$server.loading("remove", "42")', $server->raw()->loading('remove', '42'));
        $this->assertSame(
            '$server.loading({"action":"remove","args":[42],"delay":0})',
            $server->raw()->loading(['action' => 'remove', 'args' => [42], 'delay' => 0]),
        );
    }

    public function testBridgePropertyExpressionsComposeInsideAHeredoc(): void
    {
        $server = new TemplateView()->Server;
        $this->assertSame(
            '$server.busy || $server.paused || !$server.dirty',
            "{$server->busy} || {$server->paused} || !{$server->dirty}",
        );
        $this->assertSame('$server.state.title', "{$server->state}.title");
        $this->assertSame('$server.errors.title', "{$server->errors}.title");
        $this->assertSame('$server.error.message', "{$server->error}.message");
    }

    public function testCspLiteralsRetainEscapesAndSmallDecimalsInsideListsAndRecords(): void
    {
        $server = new TemplateView()->Server->raw();
        $this->assertSame(
            '$server.call("test", {"a\u0008":["\u000c","\\\\b","\\\\f",false,null,0,""]}, -0.000000123)',
            $server->call('test', ["a\x08" => ["\f", '\b', '\f', false, null, 0, '']], -1.23e-7),
        );
    }

    /**
     * Supply inputs that could not be transported as positional action arguments.
     *
     * @return iterable<string, array{array<array-key, mixed>}>
     */
    public static function invalidArguments(): iterable
    {
        yield 'named' => [['named' => 'value']];
        yield 'too many' => [array_fill(0, 33, true)];
        yield 'object' => [[new stdClass()]];
        yield 'infinite number' => [[INF]];
        yield 'unsafe integer' => [[PHP_INT_MAX]];
        yield 'prototype' => [[['constructor' => null]]];
    }

    /**
     * Reject inputs that would lose their meaning when serialized.
     *
     * @param array<array-key, mixed> $arguments Invalid inputs.
     */
    #[DataProvider('invalidArguments')]
    public function testRejectsInvalidArguments(array $arguments): void
    {
        $this->expectException(InvalidArgumentException::class);
        new TemplateView()->Server->call('test', ...$arguments);
    }

    public function testMalformedStringsCannotProducePartialExpressions(): void
    {
        $this->expectException(JsonException::class);
        new TemplateView()->Server->call('test', "\xFF");
    }
}
