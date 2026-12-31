---
title: 'Pagination'
description: Declare typed paging state and native CakePHP settings for independent island listings.
---

# Pagination

`#[Pagination]` lets CakePHP’s `PaginatorHelper` links update a list inside an
island. Use `paginate()` on the query you would normally pass to a controller.

```php
use Interact\Attribute\Pagination;
use Interact\Pagination\PaginationState;

// Inside the island
#[Pagination(settings: ['limit' => 20])]
public PaginationState $paging;
```

## Pagination options

| Attribute option | Default | Behavior                                                                        |
| ---------------- | ------- | ------------------------------------------------------------------------------- |
| `settings`       | `[]`    | Server-owned native paginator settings.                                         |
| `url`            | `false` | Bind every enabled field with `true`, or selected fields using an alias map.    |
| `history`        | `false` | Push history for every bound field with `true`, or a list of bound field names. |
| `editableLimit`  | `false` | Accept browser changes to the page size.                                        |
| `defaults`       | `[]`    | Override the initial `page`, `sort`, or `direction` selection.                  |

See [`paginate()` arguments and state](#configuration-and-state) for per-query
overrides and the values available to PHP and Alpine.

## Minimal pagination

This list shows 20 resources at a time. It assumes your application has a
`ResourcesTable` with `id` and `title` columns.

::: code-group

```php [Island]
<?php
declare(strict_types=1);

namespace App\Island;

use App\Model\Table\ResourcesTable;
use Interact\Attribute\Pagination;
use Interact\Island;
use Interact\Pagination\PaginationState;

/**
 * Lists resources in pages of 20.
 * File: src/Island/ResourcesIsland.php
 */
class ResourcesIsland extends Island
{
    #[Pagination(
        settings: [
            'limit' => 20,
            'order' => ['Resources.id' => 'asc'],
        ],
    )]
    public PaginationState $paging;

    /**
     * Fetch request-local results without transporting database rows.
     *
     * @return array<string, mixed>
     */
    public function viewData(): array
    {
        $query = $this->fetchTable(ResourcesTable::class)->find();

        return [
            'resources' => $this->paginate($query),
        ];
    }
}
```

```php [Template]
<?php
declare(strict_types=1);

use function Cake\Core\h;

/**
 * File: templates/island/resources.php
 *
 * @var \Interact\View\TemplateView $this
 * @var \Interact\Pagination\PaginationState $paging
 * @var \Cake\Datasource\Paging\PaginatedInterface<int, \Cake\Datasource\EntityInterface> $resources
 */
?>
<ul>
    <?php foreach ($resources as $resource): ?>
        <li><?= h((string)$resource->get('title')) ?></li>
    <?php endforeach; ?>
</ul>
<p><?= $this->Paginator->counter('{{start}}–{{end}} of {{count}}') ?></p>
<nav aria-label="Resource pages">
    <ul>
        <?= $this->Paginator->prev('Previous') ?>
        <?= $this->Paginator->numbers() ?>
        <?= $this->Paginator->next('Next') ?>
    </ul>
</nav>
```

```php [Mount]
<?= $this->Interact->render('Resources') ?>
```

:::

Click **Next** to load the second page. Interact remembers the page in
`$paging` and reruns the query. Only the selection travels with the browser.
See the [search demo](/demo#search) for a working Table and dataset.

## Previous and next without a total

If your readers only need **Previous** and **Next**, you can skip the count query.
Keep the `viewData()` method from the example above and pick a way to remember
where the reader stopped.

### Simple pagination

Use CakePHP's `SimplePaginator` when you want a short URL such as `?page=2`.
It still uses a page number to find the next set of rows.

```php
use Interact\Attribute\Pagination;
use Interact\Pagination\PaginationState;

#[Pagination(
    settings: ['className' => 'Simple', 'limit' => 20, 'order' => ['Resources.id' => 'asc']],
    url: true,
)]
public PaginationState $paging;
```

### Cursor pagination

For a feed that keeps growing while someone reads it, use `CursorPaginationState`
with CakePHP 5.5 or later. When the reader clicks **Next**, CakePHP starts after
the last row they saw. A new row at the top won't push that row onto the next page.

```php
use Interact\Attribute\Pagination;
use Interact\Pagination\CursorPaginationState;

#[Pagination(
    settings: ['limit' => 20, 'order' => ['Resources.id' => 'desc']],
    url: true,
    history: true,
)]
public CursorPaginationState $paging;
```

The property type selects CakePHP's `CursorPaginator`. Set `order` in the
pagination settings. Choose non-null columns that your query selects and whose
values stay stable as you browse. CakePHP adds the primary key to break ties.

### Render the links

Both modes use the same helper calls. Replace the numbered navigation and
total counter in the first example with these links.

```php
<nav aria-label="Resource pages">
    <ul>
        <?= $this->Paginator->prev('Previous') ?>
        <?= $this->Paginator->next('Next') ?>
    </ul>
</nav>
```

Try the [previous and next demo](/demo#previous-next). Follow **Next** twice,
then use your browser's **Back** button. With cursor pagination you'll see a
signed token in the URL. Pass it through unchanged. CakePHP ignores an invalid
token and Interact clears it from the accepted state.

Changing the sort or page size starts a new cursor traversal. For application
filters, call `$this->paging->reset()` in `updated()` when the filter changes,
unless the same update restores `paging.cursor`. Always apply your usual
visibility and authorization rules to the query.

## Sorting

Configure an explicit public allowlist in the attribute:

```php
#[Pagination(
    settings: [
        'limit' => 20,
        'order' => ['Resources.id' => 'asc'],
        'sortableFields' => ['title' => 'Resources.title'],
    ],
)]
public PaginationState $paging;
```

```php
<th scope="col"><?= $this->Paginator->sort('title', 'Title') ?></th>
```

Sort links toggle direction and select page one. Sorting is disabled without a
`sortableFields` allowlist. Native sort aliases and `SortField` configurations are
supported. Invalid sort keys cannot select arbitrary database columns.

## Editable page sizes

Enable `editableLimit: true`, then bind a control to the typed scalar path:

::: code-group

```html [HTML]
<select aria-label="Per page" x-interact:model.live="paging.limit">
  <option value="10">10</option>
  <option value="20" selected>20</option>
</select>
```

```php [FormHelper]
<?= $this->Form->control('pageSize', [
    'label' => 'Per page',
    'options' => [10 => '10', 20 => '20'],
    'value' => $paging->limit,
    'x-interact:model.live' => 'paging.limit',
]) ?>
```

:::

Numeric control values are converted using the declared integer type. `maxLimit`
bounds accepted sizes. Applications validate any narrower list of choices.

## Filtering and page bounds

Reset only the relevant page when application filters change:

```php
use Interact\UpdatedPaths;

public function updated(UpdatedPaths $paths): void
{
    if ($paths->has('search') && !$paths->has('paging.page')) {
        $this->paging->reset();
    }
}
```

Checking the position path lets history restore filters and paging together.
For a cursor listing, check `paging.cursor` in place of `paging.page`.
Both state types support `reset()` and keep the current sort and page size.

If the requested page is empty after a deletion, numeric pagination retries at
the last available page. Simple pagination returns to the first page because
it has no total. Interact runs the query again without replaying the action.
Renderless actions defer this work until the next render.

## Optional URL bindings

Without `url`, paging stays in signed state. Reloading starts from application defaults.
Opt into conventional flat query keys and Back/Forward history:

```php
#[Pagination(
    settings: ['limit' => 20],
    url: true,
    history: true,
)]
public PaginationState $paging;
```

For example, `$this->paging->page` maps to `?page=2`. Customize keys independently
of the PHP property name:

```php
#[Pagination(
    settings: [
        'limit' => 20,
        'maxLimit' => 50,
    ],
    url: [
        'page' => 'p',
        'sort' => 'order',
        'direction' => 'dir',
        'limit' => 'pageSize',
    ],
    history: ['page', 'limit'],
    editableLimit: true,
)]
public PaginationState $paging;
```

An alias map binds only its listed fields. History can reference only URL-bound
fields, and aliases must be unique across all URL declarations in the island.
The mount's `urlPrefix` applies to each alias: `urlPrefix: 'articles'` makes `p`
become `articles_p`. See [URL state](/guide/url-state) for history behavior.

When any enabled paging field lacks a URL binding, generated links use opaque
fragment targets and require JavaScript to apply the complete selection. Those
fragments never encode non-URL values. Opening such a link in a new tab uses the
application defaults for unbound fields. Bind every enabled paging field when
links must restore the complete listing through a normal GET without JavaScript.

## Native templates and links

Interact installs a subclass of CakePHP's `PaginatorHelper` under the usual
`Paginator` alias in island views. `setTemplates()`, template files, and per-call
`templates` options remain available:

```php
$this->Paginator->setTemplates([
    'nextActive' => '<li><a class="next-page" href="{{url}}">{{text}}</a></li>',
]);
```

Keep ordinary anchors using `{{url}}`; no Interact directive is required. The runtime
records generated links separately from their HTML. Custom helpers can extend
`Interact\View\Helper\PaginatorHelper` through the application's `TemplateView`
configuration. Helper results, options, and template changes are isolated between
island renders.

Only ordinary clicks on generated links for the current page are enhanced. Modified
clicks, new tabs, downloads, explicit `x-interact:navigate` links, and explicit alternate
destinations retain native behavior. Generated metadata is internal.

Native destination overrides (`url` or `routePlaceholders` helper options, or the
URL argument to `generateUrl()`) require every enabled paging field in the selected
listing to be URL-bound. Interact rejects these overrides for non-URL state.

## Independent listings

Declare one property per independent listing, including independent queries against
the same Table:

```php
#[Pagination(
    settings: ['limit' => 20],
    url: [
        'page' => 'articlePage',
        'sort' => 'articleSort',
        'direction' => 'articleDirection',
    ],
    history: true,
)]
public PaginationState $articlesPaging;

#[Pagination(
    settings: ['limit' => 10],
    url: [
        'page' => 'commentPage',
        'sort' => 'commentSort',
        'direction' => 'commentDirection',
    ],
    history: true,
)]
public PaginationState $commentsPaging;
```

Select the matching state when paginating:

```php
return [
    'articles' => $this->paginate(
        $articlesQuery,
        paging: $this->articlesPaging,
    ),
    'comments' => $this->paginate(
        $commentsQuery,
        paging: $this->commentsPaging,
    ),
];
```

The queries must come from application-owned finders after resource authorization.
A single declaration is selected automatically. Multiple declarations require an
explicit `paging` argument; each can paginate one query per request. Settings belong
to the selected property rather than the Table name.

With multiple results, select each through the native helper before rendering its
controls:

```php
$this->Paginator->setPaginated($articles);
// Render article controls.
$this->Paginator->setPaginated($comments);
// Render comment controls.
```

Links preserve the other listing's accepted selection, unrelated query parameters,
and unsaved drafts. Back/Forward restores all URL-bound selections without actions.
Generated links retain the original mount route, arguments, and application base
path. See the tested [multiple-paginator demo](/demo#multiple-paginators).

Independent island instances can still use mount prefixes:

```php
<?= $this->Interact->render(
    'Resources',
    key: 'articles',
    urlPrefix: 'articles',
) ?>
<?= $this->Interact->render(
    'Resources',
    key: 'products',
    urlPrefix: 'products',
) ?>
```

Their conventional page keys become `articles_page` and `products_page`.

## Configuration and state

Interact creates a fresh `PaginationState` or `CursorPaginationState` before `initialize()` on every request.
`paginate()` returns a native `PaginatedInterface` and accepts:

- `$object`: a `RepositoryInterface` or `QueryInterface`.
- `$settings`: optional native paginator overrides; defaults to `[]`.
- `$paging`: the selected state object, optional with one declaration.

Resolve queries and Tables through the application's normal locator.
Per-call settings override attribute settings using CakePHP's shallow array precedence.
Use per-call settings for request-dependent configuration, callbacks, or factory
calls such as `SortField::desc()` that cannot be evaluated in an attribute.

Each property owns its settings and selection. Native `limit`, `maxLimit`, `order`,
`finder`, per-repository settings, and `sortableFields` are supported. `className`
may select `Numeric`, `Simple` or a compatible subclass for `PaginationState`.
A `CursorPaginationState` requires a cursor paginator. Use query aliases and the
mount's `urlPrefix` to distinguish listings. Native `scope` is unsupported.

Both types implement `PaginationStateInterface`. Each has one position field
and shares the remaining controls.

| Member              | Default                     | Behavior                                                      |
| ------------------- | --------------------------- | ------------------------------------------------------------- |
| `page: int`         | `1`                         | Position for numeric and simple pagination.                   |
| `cursor: string`    | `''`                        | Cursor position. An empty string starts at the beginning.     |
| `sort: string`      | `''`                        | Public sort key; an empty key uses configured ordering.       |
| `direction: string` | `'asc'`                     | Accepted sort direction.                                      |
| `limit: int`        | `settings['limit']` or `20` | Accepted page size; writable only with `editableLimit: true`. |

Set a different initial selection with `defaults: ['sort' => 'title']`. For editable
limits, the immutable initial page size comes from top-level `settings['limit']`;
that writable selection takes precedence over per-call page-size defaults. Without
`editableLimit`, the effective native settings choose the page size on each render.

Only numbered positions accept a `page` default. Cursor listings always start with an empty cursor.

Templates receive the typed `$paging` object. PHP uses `$this->paging->page`;
browser expressions use `$server.state.paging.page`, and model bindings use `paging.page`.
Snapshots contain only the declared scalar selection under `paging`. The object,
settings, queries, entities, counts, and results stay request-local. Ordinary State
properties still reject arbitrary PHP objects. A paging property cannot also declare
`State`, `Prop`, or `Upload`.

Keep domain filtering, association access, and stable ordering in named Table
finders. Pagination never persists application data.
