<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Cake\Datasource\Paging\Exception\PageOutOfBoundsException;
use Cake\Datasource\Paging\NumericPaginator;
use Cake\Datasource\Paging\PaginatedInterface;
use Cake\Datasource\QueryInterface;
use Cake\Datasource\RepositoryInterface;
use Interact\Discovery\Definition;
use Interact\Island;
use Interact\IslandContext;
use Interact\Runtime\SnapshotData;
use Interact\Runtime\State;
use Interact\Url\UrlState;
use InvalidArgumentException;
use LogicException;

/**
 * Applies declared paging state to an application-owned query after authorization.
 *
 * Each declared listing is evaluated at most once per request. Native results and link bookkeeping stay
 * request-local; accepted scalar parameters are normalized before snapshot export.
 */
class Pagination
{
    /**
     * @var array<string, Links> One result and link context per declared listing in this request.
     */
    protected array $links = [];

    /**
     * Compose paging against the same compiled declaration and signed mount identity as rendering.
     */
    public function __construct(
        protected readonly Definition $definition,
        protected readonly SnapshotData $identity,
        protected readonly IslandContext $context,
        protected readonly ?string $query = null,
        protected readonly ?Configuration $configuration = null,
    ) {}

    /**
     * Fetch one native result page, bounding stale page numbers without replaying application actions.
     *
     * @param array<string, mixed> $settings Native paginator configuration.
     * @return \Cake\Datasource\Paging\PaginatedInterface<int, mixed>
     * @throws \Interact\Security\InvalidSnapshotException When the signed identity requires a remount.
     * @throws InvalidArgumentException When paging declarations or settings are invalid.
     * @throws LogicException When the same pagination state is reused for another dataset.
     */
    public function paginate(
        Island $island,
        RepositoryInterface|QueryInterface $object,
        array $settings,
        ?PaginationStateInterface $paging = null,
    ): PaginatedInterface {
        $path = PagePath::required($this->identity->pagePath);
        $configuration = $this->configuration ?? new Configuration($this->definition);
        $property = $configuration->select($island, $paging);
        if (isset($this->links[$property->name])) {
            throw new LogicException('Each pagination state can paginate one dataset per request.');
        }

        $fields = array_keys($property->fields());
        $state = $property->state($island);
        $params = Settings::parameters(
            $property->read($island),
            $configuration->restoresCursor($property) ? null : $this->identity->state[$property->name] ?? null,
        );
        $settings = Settings::read($object, $settings + $property->declaration->settings);
        $paginator = $configuration->forState($state, $settings);
        if (!empty($settings['scope'])) {
            throw new InvalidArgumentException('Use the island mount urlPrefix instead of a paginator scope.');
        }

        $settings['allowedParameters'] = $fields;
        unset($settings['className']);
        $result = $state instanceof CursorPaginationState
            ? $paginator->paginate($object, $params, $settings)
            : $this->bounded($paginator, $object, $params, $settings);
        $accepted = $property->accept($island, $result, $params);

        $values = new State()->export($island, $this->definition);
        foreach ($this->links as $previous) {
            $previous->accept($values);
        }

        $links = new Links(
            $path,
            $this->query ?? $this->context->request->getUri()->getQuery(),
            new UrlState()->metadata($this->definition, $this->identity->urlPrefix),
            $values,
            $this->identity->routing,
        );

        $this->links[$property->name] = $links;

        return $state instanceof CursorPaginationState
            ? new CursorPaginated($result, $links, $fields, $accepted, $property->name)
            : new Paginated($result, $links, $fields, $accepted, $property->name);
    }

    /**
     * Retry with CakePHP's fallback page, which is page one for simple pagination.
     *
     * @param array<string, mixed> $params Declared paging state.
     * @param array<string, mixed> $settings Native paginator settings.
     * @return \Cake\Datasource\Paging\PaginatedInterface<int, mixed>
     */
    protected function bounded(
        NumericPaginator $paginator,
        RepositoryInterface|QueryInterface $object,
        array $params,
        array $settings,
    ): PaginatedInterface {
        try {
            return $paginator->paginate(
                $object instanceof QueryInterface ? clone $object : $object,
                $params,
                $settings,
            );
        } catch (PageOutOfBoundsException $pageOutOfBoundsException) {
            $attributes = $pageOutOfBoundsException->getAttributes();
            /** @var array{currentPage: int} $paging */
            $paging = $attributes['pagingParams'];
            $params['page'] = $paging['currentPage'];

            return $paginator->paginate(
                $object instanceof QueryInterface ? clone $object : $object,
                $params,
                $settings,
            );
        }
    }
}
