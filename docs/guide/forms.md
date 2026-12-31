---
title: Forms and validation
description: Render CakePHP entity errors and return field feedback with setErrors().
---

<span id="forms-and-validation"></span>

# Forms and validation {#validation}

Bind the field with `x-interact:model` and call a save action with
`x-interact:submit`. The binding sends edits to PHP. Your CakePHP code
decides whether to save them.

<span id="separate-the-record-from-the-draft"></span>
<span id="render-a-normal-form"></span>
<span id="render-with-formhelper"></span>
<span id="validate-and-save-in-the-action"></span>

## Edit an article title

This example uses your `ArticlesTable`, an `Article` entity with a writable
`title`, an [update policy](/guide/authorization#protect-a-resource) and
a page that already has `$article`.

1. Save **Island** as `src/Island/Article/EditorIsland.php`.
2. Save **Template** as `templates/island/Article/editor.php`.
3. Put **Mount** on the page that has the article.

::: code-group

```php [Island]
<?php
declare(strict_types=1);

namespace App\Island\Article;

use App\Model\Entity\Article;
use App\Model\Table\ArticlesTable;
use Interact\Attribute\Action;
use Interact\Attribute\Prop;
use Interact\Attribute\State;
use Interact\Authorization\AuthorizationTrait;
use Interact\Island;
use Interact\IslandContext;

/**
 * Checks access on each request and keeps the draft between edits.
 */
class EditorIsland extends Island
{
    use AuthorizationTrait;

    #[Prop]
    public int $articleId;

    #[State(writable: true)]
    public string $title = '';

    protected Article $article;

    public function authorize(IslandContext $context): void
    {
        $this->article = $this->fetchTable(ArticlesTable::class)->get($this->articleId);
        $this->Authorization->authorize($this->article, 'update');
    }

    public function mount(): void
    {
        $this->title = $this->article->title;
    }

    #[Action]
    public function save(): void
    {
        $articles = $this->fetchTable(ArticlesTable::class);
        $this->article = $articles->patchEntity(
            $this->article,
            ['title' => $this->title],
            ['fields' => ['title']],
        );

        if (!$articles->save($this->article)) {
            $this->setErrors($this->article->getErrors() ?: [
                '_form' => ['Unable to save the article.'],
            ]);
        }
    }

    public function viewData(): array
    {
        return ['article' => $this->article];
    }
}
```

```php [Template]
<?php
declare(strict_types=1);

use function Cake\Core\h;
?>
<?= $this->Form->create($article, [
    'url' => false,
    'x-interact:submit' => '$server.call("save")',
]) ?>
    <?= $this->Form->control('title', [
        'type' => 'text',
        'value' => $title,
        'x-interact:model' => 'title',
    ]) ?>
    <?php foreach ($errors['_form'] ?? [] as $message): ?>
        <p role="alert"><?= h($message) ?></p>
    <?php endforeach; ?>
    <?= $this->Form->button('Save article') ?>
<?= $this->Form->end() ?>
```

```php [Mount]
<?= $this->Interact->render('Article/Editor', props: [
    'articleId' => (int)$article->id,
]) ?>
```

:::

Change the title, press **Save article** and reload. A valid title persists.
Try a title that fails a server validation rule. The draft stays in the field
and FormHelper shows the error.

`authorize()` checks the current record on every request. `mount()` copies
the title only once, so a later request won’t overwrite your draft.
`patchEntity()` limits the change to `title`.

## FormHelper entity errors

Return the same entity from `viewData()` that you passed to `save()`.
Fetching a fresh copy would lose its validation errors. The protected
`$article` stays on the server.

## setErrors()

Call `$this->setErrors($article->getErrors())` on failure. Interact renders
the errors with HTTP 422, makes them available as `$errors` and
`$server.errors`, and suppresses success events. FormHelper reads the entity’s
errors separately.

## Show validation errors next to a field {#rendering-errors}

For an island with writable `title` state:

::: code-group

```html [HTML]
<label for="title">Title</label>
<input
  id="title"
  name="title"
  type="text"
  x-interact:model="title"
  aria-describedby="title-errors"
/>
<ul id="title-errors" role="alert">
  <template
    x-for="(message, index) in ($server.errors.title || [])"
    :key="index"
  >
    <li x-text="message"></li>
  </template>
</ul>
```

```php [FormHelper]
<?= $this->Form->control('title', [
    'type' => 'text',
    'label' => 'Title',
    'value' => $title,
    'x-interact:model' => 'title',
]) ?>
```

:::

The FormHelper version assumes the current entity is its form context. A form
created with `null` has no entity errors; render `$errors` explicitly or use the
browser binding shown in the HTML tab.

For several fields, [bind the entire form](/directives/model#whole-forms)
to an array draft. [`x-interact:submit`](/directives/submit) prevents repeat
submissions and only sends bound edits.

<span id="add-dependent-or-conditional-fields"></span>

## Dependent and conditional fields

Reset dependent values in `updated()` and recheck allowed combinations in the
action. Hidden inputs and rendered choices are not authorization. The
[dependent fields example](/demo#dependent-fields) checks city membership
through a Table finder.

<span id="keep-protection-and-persistence-explicit"></span>

## Native form protection

Native `required`, `min`, and `max` constraints still apply. Keep server validation
as well. Whole-form models exclude CakePHP's `_csrfToken`, `_Token` subtree, and
`_method` bookkeeping. Other hidden inputs can bind; hidden fallbacks cannot
overwrite their checkbox, radio, or multiple-select value. FormProtection's field
hash is not automatically validated by the JSON protocol.
CSRF uses CakePHP's middleware and the request token header. See
[security and deployment](/security) for scoped middleware.

<span id="use-custom-or-nested-errors"></span>

## Custom and nested errors

```php
$this->setErrors([
    ...$article->getErrors(),
    '_form' => ['Please review the highlighted fields.'],
]);
```

Each field accepts message lists or CakePHP rule-to-message maps. For example,
`['title' => ['_empty' => 'A title is required.']]` becomes
`['title' => ['A title is required.']]`. Nested associations become dotted fields
such as `comments.0.body`. Interact drops the rule names. The entity is unchanged.

Use `_form` for an application-wide message, including a failed save without
field errors. Each call replaces the current feedback. `setErrors([])` clears it.

The keys at the root must be non-empty field names.

::: details How nested errors are normalized
Message strings keep their order and content. Interact discards rule names,
joins nested field names and association indices with dots, and appends
overlapping paths in traversal order. Dotted root keys also work.

Empty arrays add no messages. A bare string at the root, a null, boolean,
number, object, empty nested key or more than 32 child levels raises
`InvalidArgumentException`. Previous feedback stays intact. If you want
FormHelper to show custom errors, attach them to the entity too.
:::

## errors()

`errors(): array` returns normalized `array<string, list<string>>` feedback,
also available as PHP `$errors` and `$server.errors`.
