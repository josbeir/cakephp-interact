<?php
declare(strict_types=1);

namespace Interact\Test\TestCase\Rendering;

use Cake\Core\BasePlugin;
use Cake\Core\Plugin;
use Cake\Http\ServerRequest;
use Commerce\Island\InlineCardIsland;
use Interact\Configuration;
use Interact\Discovery\Registry;
use Interact\IslandContext;
use Interact\Loading\Options;
use Interact\Runtime\Factory;
use Interact\Runtime\RenderlessResult;
use Interact\Runtime\Runtime;
use Interact\Security\SnapshotCodec;
use Interact\Test\Fixture\Rendering\CallbackRenderer;
use Interact\Test\Fixture\Rendering\Inline\ConflictingIsland;
use Interact\Test\Fixture\Rendering\Inline\CustomServerHelper;
use Interact\Test\Fixture\Rendering\Inline\CustomView;
use Interact\Test\Fixture\Rendering\Inline\InvalidActionIsland;
use Interact\Test\Fixture\Rendering\Inline\InvalidSignatureIsland;
use Interact\Test\Fixture\Rendering\Inline\MutatingIsland;
use Interact\Test\Fixture\Rendering\Inline\PanelIsland;
use Interact\Test\TestSuite\Uploads\UploadFixture;
use Interact\TestSuite\IslandTest;
use Interact\View\Helper\InteractHelper;
use Interact\View\IslandView;
use Interact\View\TemplateView;
use InvalidArgumentException;
use Laminas\Diactoros\Stream;
use Laminas\Diactoros\UploadedFile;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Exercises class-defined output through the real request lifecycle and native view registry.
 * Signed updates must preserve nested ownership and share the configured helper with PHP templates.
 */
class InlineRenderingTest extends TestCase
{
    protected Registry $registry;

    protected SnapshotCodec $snapshots;

    protected IslandContext $context;

    protected CustomView $view;

    protected Runtime $runtime;

    protected function setUp(): void
    {
        parent::setUp();
        $this->registry = new Registry();
        $this->registry->register(PanelIsland::class);

        $this->snapshots = new SnapshotCodec(str_repeat('i', 32));
        $this->context = new IslandContext(new ServerRequest(), 'default', '/_interact/update');
        $this->view = new CustomView();
        $this->view->set('host', 'retained');

        $this->runtime = new Factory($this->registry, $this->snapshots)->create($this->view, $this->context);
    }

    public function testConfiguredViewRendersComputedDataAndPreservesChildAcrossFreshUpdates(): void
    {
        $mount = $this->runtime->mount('Panel', ['server' => 'A & B'], null, $this->context);
        $this->assertStringStartsWith('<article ', $mount->html);
        $this->assertStringContainsString('A &amp; B 1 Initial', $mount->html);
        $this->assertStringContainsString('aria-label="Quick vote"', $mount->html);
        $this->assertStringContainsString(
            '@click="$server.call(&quot;submit&quot;, &quot;Initial&quot;)"',
            $mount->html,
        );
        $this->assertSame(['server' => 'A & B', 'draft' => 'Initial'], $mount->state);
        $this->assertSame('retained', $this->view->get('host'));
        $this->assertNull($this->view->get('summary'));

        $factory = new Factory($this->registry, $this->snapshots, configuration: new Configuration([
            'view' => ['className' => CustomView::class],
        ]));
        $update = $factory->create(new TemplateView(), $this->context)->update([
            'snapshot' => $mount->snapshot,
            'updates' => ['draft' => 'Edited'],
        ], $this->context);
        $this->assertSame($mount->id, $update->id);
        $this->assertStringContainsString('A &amp; B 1 Edited', $update->html);
        $this->assertStringContainsString('data-interact-preserve=', $update->html);
        $this->assertStringNotContainsString('Quick vote', $update->html);
    }

    public function testRenderlessActionsRenderValidationAndClearItOnTheNextSuccess(): void
    {
        $mount = $this->runtime->mount('Panel', [], null, $this->context);
        $invalid = $this->runtime->update([
            'snapshot' => $mount->snapshot,
            'action' => 'submit',
            'args' => [''],
        ], $this->context);
        $this->assertStringContainsString('Invalid draft', $invalid->html);
        $cleared = $this->runtime->update([
            'snapshot' => $invalid->snapshot,
            'action' => 'submit',
            'args' => ['Valid'],
        ], $this->context);
        $this->assertStringNotContainsString('Invalid draft', $cleared->html);
        $this->assertStringContainsString('Local 1 Valid', $cleared->html);
        $silent = $this->runtime->update([
            'snapshot' => $cleared->snapshot,
            'action' => 'submit',
            'args' => ['Silent'],
        ], $this->context);
        $this->assertInstanceOf(RenderlessResult::class, $silent);
        $this->assertSame('Silent', $silent->state['draft']);
    }

    public function testManualMountWaitsForInitializationAndEscapesLabels(): void
    {
        $pending = $this->runtime->mount('Counter', ['label' => '<em>'], null, $this->context, new Options('manual'));
        $this->assertStringNotContainsString('counter-value', $pending->html);
        $ready = $this->runtime->update(['snapshot' => $pending->snapshot, 'initialize' => true], $this->context);
        $this->assertStringContainsString('<h3>&lt;em&gt;</h3>', $ready->html);
        $this->assertStringContainsString('aria-label="&lt;em&gt;"', $ready->html);
    }

    public function testInlinePluginContentUsesItsOwnElementsAndRestoresTheHost(): void
    {
        Plugin::getCollection()->add(new BasePlugin([
            'name' => 'Commerce',
            'path' => dirname(__DIR__, 2) . '/Fixture/Rendering/Plugins/Commerce/',
        ]));
        try {
            $mount = $this->runtime->mount(InlineCardIsland::class, [], null, $this->context);
            $this->assertStringContainsString('Commerce marker', $mount->html);
            $this->assertStringContainsString('$server.sync()', $mount->html);
            $this->assertNull($this->view->getPlugin());
            $this->assertSame('retained', $this->view->get('host'));
        } finally {
            Plugin::getCollection()->remove('Commerce');
        }
    }

    public function testPageIslandMountUsesInlineContentWithoutAnActionTemplate(): void
    {
        $view = new IslandView(viewOptions: ['interact' => ['alias' => 'QuickVote']]);
        $view->loadHelper('Interact', ['className' => InteractHelper::class, 'context' => $this->context]);
        $this->assertStringContainsString('Was this helpful?', $view->render(layout: false));
    }

    public function testMismatchedHelperFailsWithTheExpectedClassAndRestoresHostScope(): void
    {
        $view = new TemplateView();
        $view->set('host', 'original');

        $runtime = new Factory($this->registry, $this->snapshots)->create($view, $this->context);
        $this->expectException(LogicException::class);
        $this->expectExceptionMessageMatches('/' . preg_quote(CustomServerHelper::class, '/') . '/');
        try {
            $runtime->mount('Panel', [], null, $this->context);
        } finally {
            $this->assertSame('original', $view->get('host'));
            $this->assertNull($view->get('summary'));
        }
    }

    public function testFileOnlyRendererDoesNotReceiveTheLiveIsland(): void
    {
        $runtime = new Runtime($this->registry, $this->snapshots, new CallbackRenderer(static fn(): string => ''));
        $this->expectException(LogicException::class);
        $this->expectExceptionMessageMatches('/does not support inline islands/');
        $runtime->mount('Counter', [], null, $this->context);
    }

    /**
     * Supply invalid declarations for the reserved render hook.
     *
     * @return iterable<string, array{class-string, string}>
     */
    public static function invalidDeclarations(): iterable
    {
        yield 'action' => [InvalidActionIsland::class, 'without #[Action]'];
        yield 'view' => [InvalidSignatureIsland::class, 'TemplateView'];
        yield 'inherited hook and element' => [ConflictingIsland::class, 'explicit template or element'];
    }

    #[DataProvider('invalidDeclarations')]
    public function testRejectsAmbiguousRenderingAtRegistration(string $class, string $reason): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessageMatches('/' . preg_quote($reason, '/') . '/');
        $this->registry->register($class);
    }

    public function testInlineRenderingCannotDiscardAStagedUpload(): void
    {
        $this->registry->register(MutatingIsland::class);
        $uploads = new UploadFixture();
        try {
            $factory = new Factory($this->registry, $this->snapshots, $uploads->manager());
            $test = new IslandTest($factory, $this->context, 'Mutating', ['channel' => 'upload']);
            $stream = new Stream('php://temp', 'w+');
            $stream->write('Text');
            $stream->rewind();
            $file = new UploadedFile($stream, 4, UPLOAD_ERR_OK, 'sample.txt', 'text/plain');
            $this->expectException(LogicException::class);
            $this->expectExceptionMessageMatches('/render\(\) cannot change/');
            $test->upload('file', $file);
        } finally {
            $uploads->close();
        }
    }

    /**
     * Supply mutation channels which would invalidate a response after state export.
     *
     * @return iterable<string, array{string}>
     */
    public static function mutations(): iterable
    {
        foreach (['prop', 'state', 'errors', 'events'] as $channel) {
            yield $channel => [$channel];
        }
    }

    #[DataProvider('mutations')]
    public function testInlineRenderingCannotChangeExportedData(string $channel): void
    {
        $this->registry->register(MutatingIsland::class);
        $this->expectException(LogicException::class);
        $this->expectExceptionMessageMatches('/render\(\) cannot change/');
        $this->runtime->mount('Mutating', ['channel' => $channel], null, $this->context);
    }
}
