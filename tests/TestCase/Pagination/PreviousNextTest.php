<?php
declare(strict_types=1);

namespace Interact\Test\TestCase\Pagination;

use Cake\Datasource\Paging\CursorPaginator;
use Dom\Element;
use Dom\HTMLDocument;
use Dom\XPath;
use Interact\Test\TestSuite\Http\HttpTestCase;

/**
 * Exercise the same native helper links through the demo page and signed HTTP updates.
 * Both listings deliberately omit page counts and use independent URL names.
 */
class PreviousNextTest extends HttpTestCase
{
    /**
     * Simple pagination follows offsets and handles a stale position without a total count.
     */
    public function testSimpleNavigation(): void
    {
        $mount = $this->mounted(url: '/search/previous-next');
        $this->assertResponseContains('simple_page=2');
        $this->update(['snapshot' => $mount['snapshot'], 'updates' => ['paging.page' => 2]]);
        $this->assertResponseOk();
        $this->assertResponseContains('"page":2');
        $this->assertResponseContains('#6 ');
        $this->assertResponseContains('simple_page=3');
        $this->update(['snapshot' => $this->nextSnapshot(), 'updates' => ['paging.page' => 999]]);
        $this->assertResponseOk();
        $this->assertResponseContains('"page":1');
        $this->assertResponseContains('#1 ');
    }

    /**
     * Follow the real token rendered by CakePHP and verify normalization after a size edit.
     */
    public function testCursorNavigation(): void
    {
        if (!class_exists(CursorPaginator::class)) {
            $this->markTestSkipped('Cursor pagination requires CakePHP 5.5 or later.');
        }

        $mount = $this->mounted(1, '/search/previous-next?simple_page=3');
        $document = HTMLDocument::createFromString((string)$this->_response?->getBody());
        $link = new XPath($document)->query('//*[@href and contains(@href, "feed_cursor=")]')
            ->item(0);
        $this->assertInstanceOf(Element::class, $link);
        $params = [];
        parse_str((string)parse_url((string)$link->getAttribute('href'), PHP_URL_QUERY), $params);
        $this->assertSame('3', $params['simple_page']);
        $this->assertIsString($params['feed_cursor']);
        $token = $params['feed_cursor'];
        $this->assertNotEmpty($token);

        $this->update(['snapshot' => $mount['snapshot'], 'updates' => ['paging.cursor' => $token]]);
        $this->assertResponseOk();
        $this->assertResponseContains('"cursor":"' . $token . '"');
        $this->assertResponseContains('#6 ');
        $this->assertResponseNotContains('#5 ');

        $this->update(['snapshot' => $this->nextSnapshot(), 'updates' => ['paging.limit' => 10]]);
        $this->assertResponseOk();
        $this->assertResponseContains('"cursor":""');
        $this->assertResponseContains('#1 ');
        $this->assertResponseContains('#10 ');

        $this->update(['snapshot' => $mount['snapshot'], 'updates' => ['paging.cursor' => 'invalid']]);
        $this->assertResponseOk();
        $this->assertResponseContains('"cursor":""');
        $this->assertResponseContains('#1 ');
    }
}
