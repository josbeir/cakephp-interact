<?php
declare(strict_types=1);

namespace Interact\Test\TestCase\Pagination;

use Cake\Datasource\Paging\CursorPaginator;
use Cake\Http\ServerRequest;
use Cake\TestSuite\TestCase;
use Interact\Attribute\Pagination;
use Interact\Discovery\Definition;
use Interact\Discovery\Registry;
use Interact\Pagination\Configuration;
use Interact\Pagination\CursorPaginationState;
use Interact\Pagination\PaginationProperty;
use Interact\Pagination\Settings;
use Interact\Runtime\State;
use Interact\Test\Fixture\Pagination\MixedPagingIsland;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use ReflectionProperty;

/**
 * Check that cursor transport stays independent of page numbers, native settings and other listings.
 */
class CursorDeclarationTest extends TestCase
{
    /**
     * Restore a prefixed URL and edit each position without replacing its PHP object.
     */
    public function testMixedPositionsAndReset(): void
    {
        $definition = new Definition(MixedPagingIsland::class);
        $island = new Registry()->create($definition, new ServerRequest());
        $this->assertInstanceOf(MixedPagingIsland::class, $island);
        $state = new State();
        $state->initializeUrl($island, $definition, '?lib_after=opaque.token&lib_p=4', 'lib');
        $this->assertSame(4, $island->pages->page);
        $this->assertSame('opaque.token', $island->feed->cursor);
        $this->assertTrue($state->urlMetadata($definition, 'lib')['feed.cursor']['history']);
        $this->assertSame('feed', new Configuration($definition)->select($island, $island->feed)->name);
        $owned = $island->feed;
        $state->apply($island, $definition, ['feed.cursor' => 'next.token', 'feed.sort' => 'title']);
        $this->assertSame($owned, $island->feed);
        $this->assertSame(
            ['cursor' => 'next.token', 'sort' => 'title', 'direction' => 'asc'],
            $state->export($island, $definition)['feed'],
        );
        $island->feed->reset();
        $this->assertSame('', $island->feed->cursor);
        $this->assertSame(5, $island->feed->limit);
        $this->assertSame('title', $island->feed->sort);
        $this->assertSame(4, $island->pages->page);
        $island->pages->reset();
        $this->assertSame(1, $island->pages->page);
    }

    /**
     * A history entry may restore a new cursor and the matching sort together.
     */
    public function testSortChangesResetOnlyThePreviousPosition(): void
    {
        $previous = ['cursor' => 'first', 'sort' => 'title', 'direction' => 'asc'];
        $changed = ['direction' => 'desc'] + $previous;
        $this->assertSame('', Settings::parameters($changed, $previous)['cursor']);
        $restored = ['cursor' => 'second'] + $changed;
        $this->assertSame($restored, Settings::parameters($restored, $previous));
    }

    /**
     * Only the declared string position and sort fields can be restored.
     *
     * @param array<string, mixed> $edits
     */
    #[DataProvider('invalidEdits')]
    public function testRejectsInvalidEdits(array $edits): void
    {
        $definition = new Definition(MixedPagingIsland::class);
        $island = new Registry()->create($definition, new ServerRequest());
        $this->expectException(InvalidArgumentException::class);
        new State()->apply($island, $definition, $edits);
    }

    /**
     * Try invalid types, positions belonging to the other listing and fixed settings.
     *
     * @return iterable<string, array{array<string, mixed>}>
     */
    public static function invalidEdits(): iterable
    {
        yield 'integer' => [['feed.cursor' => 2]];
        yield 'null' => [['feed.cursor' => null]];
        yield 'numbered cursor' => [['feed.page' => 1]];
        yield 'cursor on simple' => [['pages.cursor' => 'token']];
        yield 'fixed limit' => [['feed.limit' => 100]];
    }

    /**
     * Reject page defaults for properties without a numeric position.
     */
    public function testCursorRejectsPageDefault(): void
    {
        $this->expectException(InvalidArgumentException::class);
        new PaginationProperty(
            new ReflectionProperty(MixedPagingIsland::class, 'feed'),
            new Pagination(defaults: ['page' => 2]),
        );
    }

    /**
     * Give an actionable error on older installations and reject mismatched paginators on newer ones.
     */
    public function testIncompatiblePaginator(): void
    {
        $configuration = new Configuration(new Definition(MixedPagingIsland::class));
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessageMatches(
            class_exists(CursorPaginator::class) ? '/CursorPaginationState/' : '/CakePHP 5[.]5/',
        );
        $configuration->forState(new CursorPaginationState(), ['className' => 'Simple']);
    }
}
