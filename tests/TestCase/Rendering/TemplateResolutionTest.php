<?php
declare(strict_types=1);

namespace Interact\Test\TestCase\Rendering;

use Acme\Catalog\Island\ProductCardIsland as ProductCard;
use Cake\Core\BasePlugin;
use Cake\Core\Configure;
use Cake\Core\Plugin;
use Cake\Http\Response;
use Cake\Http\ServerRequest;
use Cake\Http\Session;
use Cake\View\Exception\MissingTemplateException;
use Commerce\Island\AbstractIsland;
use Commerce\Island\Article\EditorIsland as Editor;
use Commerce\Island\CrossPluginIsland as CrossPlugin;
use Commerce\Island\ExplicitElementIsland as ExplicitElement;
use Commerce\Island\ExplicitTemplateIsland as ExplicitTemplate;
use Commerce\Island\LiteralTemplateIsland as LiteralTemplate;
use Interact\Discovery\Declaration;
use Interact\Discovery\Definition;
use Interact\Discovery\Registry;
use Interact\Http\FailureResponder;
use Interact\Http\UpdateHandler;
use Interact\IslandContext;
use Interact\Loading\Options;
use Interact\Rendering\PhpRenderer;
use Interact\Runtime\Factory;
use Interact\Security\SnapshotCodec;
use Interact\Test\Fixture\Rendering\App\Island\Article\EditorIsland as LocalEditor;
use Interact\Test\Fixture\Rendering\App\Island\CounterIsland;
use Interact\Test\Fixture\Rendering\UnlocatedIsland;
use Interact\View\Helper\InteractHelper;
use Interact\View\TemplateView;
use InvalidArgumentException;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;
use TestApp\Island\CounterIsland as Counter;
use TestApp\Island\TaskBoardIsland;

/**
 * Exercises inferred native templates, plugin ownership, and CakePHP's override cascade.
 * Real plugin files and signed updates keep class resolution and rendering assertions connected.
 */
class TemplateResolutionTest extends TestCase
{
    protected mixed $previousPaths;

    protected string $fixtures;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fixtures = dirname(__DIR__, 2) . '/Fixture/Rendering/';
        $this->previousPaths = Configure::read('App.paths.templates');
        Configure::write('App.paths.templates', [$this->fixtures . 'templates/']);
        foreach (['Commerce' => 'Commerce', 'Acme/Catalog' => 'Catalog'] as $name => $directory) {
            Plugin::getCollection()->add(new BasePlugin([
                'name' => $name,
                'path' => $this->fixtures . 'Plugins/' . $directory . '/',
            ]));
        }
    }

    protected function tearDown(): void
    {
        foreach (['Commerce', 'Acme/Catalog', 'PreviewTheme', 'Umbrella'] as $name) {
            Plugin::getCollection()->remove($name);
        }

        Configure::write('App.paths.templates', $this->previousPaths);
        parent::tearDown();
    }

    /**
     * Supply class structures and explicit native rendering targets.
     *
     * @return iterable<string, array{class-string<\Interact\Island>, string, string|null}> Native rendering targets.
     */
    public static function targets(): iterable
    {
        yield 'application subclass' => [LocalEditor::class, 'island/Article/editor', null];
        yield 'custom application namespace' => [TaskBoardIsland::class, 'island/task_board', null];
        yield 'class suffix' => [CounterIsland::class, 'island/counter', null];
        yield 'nested plugin' => [Editor::class, 'Commerce.island/Article/editor', 'Commerce'];
        yield 'vendor plugin' => [ProductCard::class, 'Acme/Catalog.island/product_card', 'Acme/Catalog'];
        yield 'explicit template' => [ExplicitTemplate::class, 'Commerce.island/Article/editor', 'Commerce'];
        yield 'explicit element' => [ExplicitElement::class, 'Commerce.card', 'Commerce'];
        yield 'other plugin' => [CrossPlugin::class, 'Acme/Catalog.island/product_card', 'Commerce'];
        yield 'literal dot' => [LiteralTemplate::class, 'Commerce.literal.name', 'Commerce'];
    }

    /**
     * Verify each class's compiled native rendering target.
     *
     * @param class-string<\Interact\Island> $class Island declaration under test.
     */
    #[DataProvider('targets')]
    public function testCompilesClassDerivedAndExplicitTargets(string $class, string $target, ?string $owner): void
    {
        $definition = new Definition($class);
        $this->assertSame($owner, $definition->plugin);
        $this->assertSame(
            $target,
            $definition->declaration->element ?? $definition->declaration->template,
        );
    }

    public function testInferenceRequiresAnIslandNamespace(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessageMatches('/explicit template or element/');
        new Definition(UnlocatedIsland::class);
    }

    public function testMostSpecificLoadedSourceRootOwnsManualRegistrations(): void
    {
        Plugin::getCollection()->add(new BasePlugin([
            'name' => 'Umbrella',
            'path' => $this->fixtures,
            'classPath' => $this->fixtures . 'Plugins/',
        ]));
        $registry = new Registry();
        $registry->register(Editor::class);
        $this->assertSame('Commerce', $registry->definition('Commerce.Article/Editor')->plugin);
    }

    public function testNamesResolveOnDemandWithoutRegistrationOrDiscovery(): void
    {
        $registry = new Registry();
        $editor = $registry->definition('Commerce.article/editor');
        $this->assertSame(Editor::class, $editor->class);
        $this->assertSame('Commerce', $editor->plugin);
        $this->assertSame($editor, $registry->definition('Commerce.Article/Editor'));
        $request = new ServerRequest();
        $this->assertNotSame($registry->create($editor, $request), $registry->create($editor, $request));
        $this->assertSame(ProductCard::class, $registry->definition('Acme/Catalog.product_card')->class);
        $this->assertSame('Commerce.island/Article/editor', $editor->declaration->template);
    }

    public function testClassReferencesResolveToTheSameCachedNames(): void
    {
        foreach ([
            Counter::class => 'Counter',
            Editor::class => 'Commerce.Article/Editor',
            ProductCard::class => 'Acme/Catalog.ProductCard',
        ] as $class => $name) {
            $registry = new Registry();
            $definition = $registry->resolve($class);
            $this->assertSame($name, $definition->declaration->name);
            $this->assertSame($definition, $registry->definition($name));
            $this->assertSame($definition, $registry->resolve($class));
            $this->assertSame($definition, $registry->resolve($name));

            $namedRegistry = new Registry();
            $this->assertSame($namedRegistry->definition($name), $namedRegistry->resolve($class));
        }
    }

    public function testRegisteredClassReferencesKeepTheirExplicitName(): void
    {
        $registry = new Registry();
        $registry->register(CounterIsland::class, 'External');
        $this->assertSame($registry->definition('External'), $registry->resolve(CounterIsland::class));
    }

    /**
     * Supply invalid class references and a conventional name already mapped to another class.
     *
     * @return iterable<string, array{string, string|null}> Rejected mount selectors and plugin to unload.
     */
    public static function invalidClassReferences(): iterable
    {
        yield 'missing' => ['Missing\\Island\\UnknownIsland', null];
        yield 'unrelated' => [self::class, null];
        yield 'abstract' => [AbstractIsland::class, null];
        yield 'outside application' => [CounterIsland::class, null];
        yield 'unloaded plugin' => [Editor::class, 'Commerce'];
        yield 'collision' => [Editor::class, null];
    }

    #[DataProvider('invalidClassReferences')]
    public function testRejectsClassReferencesThatCannotResolveOnLaterRequests(
        string $class,
        ?string $unloadedPlugin,
    ): void {
        $registry = new Registry();
        if ($unloadedPlugin !== null) {
            Plugin::getCollection()->remove($unloadedPlugin);
        } elseif ($class === Editor::class) {
            $registry->register(LocalEditor::class, 'Commerce.Article/Editor');
        }

        $this->expectException(InvalidArgumentException::class);
        $registry->resolve($class);
    }

    public function testHelperClassReferencesUseTheCanonicalIdentityAndDefaultKey(): void
    {
        $this->enableOverrides();
        $context = new IslandContext(
            new ServerRequest([
                'session' => new Session(['defaults' => 'php', 'ini' => ['session.use_cookies' => 0]]),
            ]),
            'default',
            '/_interact/update',
        );
        $codec = new SnapshotCodec(str_repeat('v', 32));
        $view = $this->hostView();
        $helper = new InteractHelper($view, ['autoScript' => false, 'document' => false]);
        $helper->attach(new Factory(new Registry(), $codec)->create($view, $context), $context);
        foreach (['Commerce.article/editor', Editor::class] as $selector) {
            $html = $helper->render($selector);
            $this->assertStringContainsString('Application override: 0', $html);
            $matches = [];
            $this->assertSame(1, preg_match('/data-interact-snapshot="([^"]+)"/', $html, $matches));
            $data = $codec->open(html_entity_decode($matches[1]), $context->binding(), $context->scope);
            $this->assertSame('Commerce.Article/Editor', $data['alias']);
            $this->assertSame('Commerce.Article/Editor', $data['key']);
        }
    }

    /**
     * Supply malformed selectors and classes that must not become callable islands.
     *
     * @return iterable<string, array{string}> Invalid public selectors.
     */
    public static function invalidNames(): iterable
    {
        foreach ([
            'empty name' => '',
            'parent path' => '../Counter',
            'absolute path' => '/Counter',
            'nested parent path' => 'Article/../Editor',
            'fully qualified class' => Editor::class,
            'repeated plugin separator' => 'Commerce..Article/Editor',
            'unknown plugin' => 'UnknownPlugin.Counter',
            'unknown island' => 'Commerce.Unknown',
            'non-island class' => 'Commerce.NotAn',
            'abstract island' => 'Commerce.Abstract',
        ] as $scenario => $name) {
            yield $scenario => [$name];
        }
    }

    #[DataProvider('invalidNames')]
    public function testRejectsUnboundedNamesAndNonIslandClasses(string $name): void
    {
        $this->expectException(InvalidArgumentException::class);
        new Registry()->definition($name);
    }

    public function testRenderCanChangeOnlyTheRootTag(): void
    {
        $definition = new Registry()->definition('Commerce.Tagged');
        $this->assertSame('Commerce.island/tagged', $definition->declaration->template);
        $this->assertSame('section', $definition->declaration->tag);
    }

    public function testConfiguredApplicationNamespaceDeterminesTheIslandRoot(): void
    {
        $namespace = (string)Configure::read('App.namespace');
        Configure::write('App.namespace', 'Interact\\Test\\Fixture\\Rendering\\App\\Island\\Site');
        try {
            $definition = new Registry()->definition('Editor');
            $this->assertSame('island/editor', $definition->declaration->template);
            $this->assertSame('Editor', $definition->declaration->name);
        } finally {
            Configure::write('App.namespace', $namespace);
        }
    }

    public function testExplicitNamesRetainClassOwnedViews(): void
    {
        $registry = new Registry();
        $registry->register(Editor::class, 'shop_editor');

        $definition = $registry->definition('ShopEditor');
        $this->assertSame(Editor::class, $definition->class);
        $this->assertSame('Commerce.island/Article/editor', $definition->declaration->template);
    }

    public function testPluginTemplateAndItsRelativeElementsRenderNatively(): void
    {
        $html = new PhpRenderer(new TemplateView())->render(new Definition(Editor::class), ['count' => 3]);
        $this->assertStringContainsString('Plugin editor: 3', $html);
        $this->assertStringContainsString('Commerce marker', $html);
        $this->assertStringNotContainsString('Application marker', $html);
    }

    public function testApplicationOverridesPluginTemplatesAndElements(): void
    {
        $this->enableOverrides();
        $renderer = new PhpRenderer(new TemplateView());
        $this->assertStringContainsString('Application override: 4', $renderer->render(new Definition(Editor::class), [
            'count' => 4,
        ]));
        $this->assertStringContainsString('Application element override: 5', $renderer->render(
            new Definition(ExplicitElement::class),
            ['count' => 5],
        ));
        $this->assertStringContainsString('Application catalog override: 6', $renderer->render(
            new Definition(CrossPlugin::class),
            ['count' => 6],
        ));
    }

    public function testCrossPluginAndLiteralDotTargetsRetainNativeSemantics(): void
    {
        $renderer = new PhpRenderer(new TemplateView());
        $this->assertStringContainsString('Catalog card: 2', $renderer->render(new Definition(CrossPlugin::class), [
            'count' => 2,
        ]));
        $this->assertStringContainsString('Literal dot template', $renderer->render(
            new Definition(LiteralTemplate::class),
            [],
        ));
        $element = $renderer->render(new Definition(ExplicitElement::class), ['count' => 1]);
        $this->assertStringContainsString('Plugin element: 1', $element);
        $this->assertStringContainsString('@click="$server.call(&quot;increment&quot;)"', $element);
    }

    public function testThemeOverridesTakeNativePrecedence(): void
    {
        $this->enableOverrides();
        Plugin::getCollection()->add(new BasePlugin([
            'name' => 'PreviewTheme',
            'path' => $this->fixtures . 'theme/',
        ]));
        $view = new TemplateView(viewOptions: ['theme' => 'PreviewTheme']);
        $this->assertStringContainsString('Theme override', new PhpRenderer($view)->render(
            new Definition(Editor::class),
            ['count' => 0],
        ));
    }

    public function testNestedIslandsRestorePluginAndHostViewScope(): void
    {
        $view = $this->hostView();
        $html = new PhpRenderer($view)->render(new Definition(Editor::class), [
            'count' => 2,
            'child' => new Definition(LocalEditor::class)->declaration,
        ]);
        $this->assertSame(2, substr_count($html, 'Commerce marker'));
        $this->assertStringContainsString('Application marker', $html);
        $this->assertStringContainsString('Application editor: 2', $html);
        $this->assertHostScope($view);
    }

    public function testExceptionsRestorePluginAndHostViewScope(): void
    {
        $view = $this->hostView();
        try {
            $view->island(new Declaration('throwing', template: 'island/Rendering/throws_exception'), []);
            $this->fail('The template must throw.');
        } catch (RuntimeException $runtimeException) {
            $this->assertSame('Template failure.', $runtimeException->getMessage());
        }

        $this->assertHostScope($view);
    }

    public function testMissingInferredTemplatesUseTheNativeExceptionAndRestoreScope(): void
    {
        $view = $this->hostView();
        try {
            new PhpRenderer($view)->render(new Definition(CounterIsland::class), []);
            $this->fail('The inferred template must be missing.');
        } catch (MissingTemplateException $missingTemplateException) {
            $this->assertStringContainsString('island/counter.php', $missingTemplateException->getMessage());
        }

        $this->assertHostScope($view);
    }

    public function testTemplatesCanExtendOtherNativeTemplates(): void
    {
        $html = new TemplateView()->island(
            new Declaration('extending', template: 'island/Rendering/extends_parent'),
            [],
        );
        $this->assertStringContainsString('<article>', $html);
        $this->assertStringContainsString('Extended island', $html);
    }

    public function testRenderingRequiresCompiledDefaults(): void
    {
        $this->expectException(LogicException::class);
        new TemplateView()->island(new Declaration('uncompiled'), []);
    }

    public function testSignedUpdatesAndDeferredInitializationUseTheSameOverride(): void
    {
        $this->enableOverrides();
        $request = new ServerRequest([
            'session' => new Session(['defaults' => 'php', 'ini' => ['session.use_cookies' => 0]]),
            'environment' => ['REQUEST_METHOD' => 'POST'],
            'url' => '/_interact/update',
        ]);
        $context = new IslandContext($request, 'default', '/_interact/update');
        $registry = new Registry();
        $factory = new Factory($registry, new SnapshotCodec(str_repeat('v', 32)));
        $runtime = $factory->create($this->hostView(), $context);
        $initial = $runtime->mount(Editor::class, [], 'editor', $context);
        $this->assertStringContainsString('Application override: 0', $initial->html);
        $freshFactory = new Factory(new Registry(), new SnapshotCodec(str_repeat('v', 32)));
        $handler = new UpdateHandler($freshFactory, new FailureResponder());
        $response = $handler->handle($request->withParam('plugin', 'Interact')
            ->withParsedBody([
                'version' => 1,
                'snapshot' => $initial->snapshot,
                'action' => 'increment',
            ]), new Response());
        $this->assertSame(200, $response->getStatusCode());
        $this->assertStringContainsString('Application override: 1', (string)$response->getBody());
        $pending = $runtime->mount(Editor::class, [], 'deferred', $context, new Options('manual'));
        $initialized = $freshFactory->create($this->hostView(), $context)->update([
            'snapshot' => $pending->snapshot,
            'initialize' => true,
        ], $context);
        $this->assertStringContainsString('Application override: 0', $initialized->html);
    }

    /**
     * Enable application-owned files using CakePHP's normal plugin override directory.
     */
    protected function enableOverrides(): void
    {
        Configure::write('App.paths.templates', [
            $this->fixtures . 'overrides/',
            $this->fixtures . 'templates/',
        ]);
    }

    /**
     * Create unrelated host settings that must never determine island rendering.
     */
    protected function hostView(): TemplateView
    {
        $view = new TemplateView();
        $view->setPlugin('Acme/Catalog')->setTemplatePath('Host')->setSubDir('Admin');
        $view->set('host', 'retained');

        return $view;
    }

    /**
     * Assert that island rendering restored every configured host lookup input.
     */
    protected function assertHostScope(TemplateView $view): void
    {
        static::assertSame('Acme/Catalog', $view->getPlugin());
        static::assertSame('Host', $view->getTemplatePath());
        static::assertSame('Admin', $view->getSubDir());
        static::assertSame('retained', $view->get('host'));
        static::assertNull($view->get('count'));
    }
}
