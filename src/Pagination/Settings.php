<?php
declare(strict_types=1);

namespace Interact\Pagination;

use Cake\Datasource\QueryInterface;
use Cake\Datasource\RepositoryInterface;

/**
 * Resolves native per-repository settings before enforcing an explicit client sorting allowlist.
 * Application configuration remains separate from writable browser parameters.
 */
class Settings
{
    /**
     * A sort or size edit invalidates a reused position. Explicit history restorations
     * have no previous selection to compare against, even if the cursor is unchanged.
     *
     * @param array<string, int|string> $params
     */
    public static function staleCursor(array $params, mixed $previous): bool
    {
        return (
            isset($params['cursor'])
                && is_array($previous)
                && ($previous['cursor'] ?? null) === $params['cursor']
                && $previous !== $params
        );
    }

    /**
     * Prepare the native request with the accepted position and optional ordering.
     *
     * @param array<string, int|string> $params
     * @return array<string, int|string>
     */
    public static function parameters(array $params, mixed $previous): array
    {
        if (isset($params['page'])) {
            $params['page'] = max(1, (int)$params['page']);
        } elseif (static::staleCursor($params, $previous)) {
            $params['cursor'] = '';
        }

        if ($params['sort'] === '') {
            unset($params['sort'], $params['direction']);
        }

        return $params;
    }

    /**
     * Apply native per-repository defaults before enforcing the explicit sort allowlist.
     *
     * @param array<string, mixed> $settings Application-owned configuration.
     * @return array<string, mixed> Effective settings for a single repository.
     */
    public static function read(RepositoryInterface|QueryInterface $object, array $settings): array
    {
        $repository = $object instanceof QueryInterface ? $object->getRepository() : $object;
        $alias = $repository?->getAlias() ?? '';
        if (isset($settings[$alias])) {
            /** @var array<string, mixed> $scoped */
            $scoped = $settings[$alias];
            // Keep a listing-wide paginator when the repository only overrides query options.
            $settings = $scoped + array_intersect_key($settings, ['className' => true]);
        }

        $settings['sortableFields'] ??= [];

        return $settings;
    }
}
