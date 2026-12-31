<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Cake\Datasource\Paging\PaginatedInterface;
use Interact\Attribute\Pagination;
use Interact\Discovery\Property;
use Interact\Island;
use Interact\Url\Binding;
use InvalidArgumentException;
use Override;
use ReflectionNamedType;
use ReflectionProperty;

/**
 * Compiles one declared paging property into a closed scalar transport schema.
 *
 * The PHP object remains request-local. Browser edits cannot add fields, change settings,
 * choose object classes, or make a fixed page size writable.
 */
readonly class PaginationProperty extends Property
{
    protected Selection $selection;

    /**
     * Validate the native property and its independently owned paging declaration.
     */
    public function __construct(ReflectionProperty $reflection, public Pagination $declaration)
    {
        parent::__construct($reflection, false, true);
        $type = $reflection->getType();
        assert($type instanceof ReflectionNamedType);
        $this->selection = new Selection($declaration, $type->getName() === CursorPaginationState::class);
        $this->bindings();
    }

    /**
     * Restrict object transport to the two built-in paging types.
     */
    #[Override]
    protected function transportType(ReflectionNamedType $type): string
    {
        if (
            !in_array($type->getName(), [PaginationState::class, CursorPaginationState::class], true)
            || $type->allowsNull()
        ) {
            throw new InvalidArgumentException(
                'Pagination requires a non-nullable PaginationState or CursorPaginationState property.',
            );
        }

        return 'array';
    }

    /**
     * Return enabled scalar fields and their immutable reload defaults.
     *
     * @return array<string, int|string>
     */
    public function fields(): array
    {
        return $this->selection->fields();
    }

    /**
     * Initialize a fresh, owned object before application setup without restoring browser input.
     */
    public function initialize(Island $island): void
    {
        $state = $this->selection->cursor ? new CursorPaginationState() : new PaginationState();
        $this->reflection->setValue($island, $state);
        $this->assign($island, $this->fields());
    }

    /**
     * Read the native object without allowing it into snapshot encoding.
     */
    public function state(Island $island): PaginationState|CursorPaginationState
    {
        /** @var mixed $state */
        $state = $this->reflection->getValue($island);
        assert($state instanceof PaginationState || $state instanceof CursorPaginationState);

        return $state;
    }

    /**
     * Encode only enabled scalar fields from the request-local object.
     *
     * @return array<string, int|string>
     */
    #[Override]
    public function read(Island $island): array
    {
        $state = $this->state($island);
        $position = $state instanceof CursorPaginationState ? ['cursor' => $state->cursor] : ['page' => $state->page];
        $values = array_intersect_key(
            $position
                + [
                    'sort' => $state->sort,
                    'direction' => $state->direction,
                    'limit' => $state->limit,
                ],
            $this->fields(),
        );
        $this->validate($values);

        return $values;
    }

    /**
     * Normalize only explicit client paging fields, keeping default database ordering out of sort state.
     *
     * @param \Cake\Datasource\Paging\PaginatedInterface<int, mixed> $result Native accepted results.
     * @param array<string, mixed> $params Declared incoming paging values.
     * @return array{sort: string, direction: string} Normalized native parameters.
     */
    public function accept(
        Island $island,
        PaginatedInterface $result,
        array $params,
    ): array {
        $state = $this->state($island);
        $accepted = [
            'sort' => isset($params['sort']) ? (string)$result->pagingParam('sort') : '',
            'direction' => (string)($result->pagingParam('direction') ?? 'asc'),
        ];
        if ($accepted['sort'] === '') {
            $accepted['direction'] = 'asc';
        }

        if ($state instanceof CursorPaginationState) {
            $state->cursor = (string)($result->pagingParam('cursor') ?? '');
        } else {
            $state->page = $result->currentPage();
        }

        $state->sort = $accepted['sort'];
        $state->direction = $accepted['direction'];
        $state->limit = $result->perPage();

        return $accepted;
    }

    /**
     * Restore a validated scalar selection while retaining the owned object identity.
     */
    #[Override]
    public function assign(Island $island, mixed $value): void
    {
        $values = $this->selection->decode($value);
        $state = $this->state($island);
        if ($state instanceof CursorPaginationState) {
            assert(isset($values['cursor']));
            $state->cursor = $values['cursor'];
        } else {
            assert(isset($values['page']));
            $state->page = $values['page'];
        }

        $state->sort = $values['sort'];
        $state->direction = $values['direction'];
        $state->limit = $values['limit'];
    }

    /**
     * Reject missing, extra, mistyped, and browser-unsafe fields before application behavior.
     */
    #[Override]
    public function validate(mixed $value): void
    {
        $this->selection->decode($value);
    }

    /**
     * Describe exact scalar capabilities, never exposing the object as an arbitrary writable array.
     *
     * @return array<string, array{type: string, nullable: bool}>
     */
    #[Override]
    public function writableFields(): array
    {
        $fields = [];
        foreach ($this->fields() as $name => $default) {
            $fields[$this->name . '.' . $name] = ['type' => is_int($default) ? 'int' : 'string', 'nullable' => false];
        }

        return $fields;
    }

    /**
     * Bind selected scalar paths to flat query aliases independently of PHP object ownership.
     *
     * @return array<string, Binding>
     */
    #[Override]
    public function bindings(): array
    {
        return new PaginationBindings($this->declaration)->compile($this->name, $this->fields());
    }
}
