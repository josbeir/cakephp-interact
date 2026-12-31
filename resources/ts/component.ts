import type { InferInterceptors, Magics, XDataContext } from 'alpinejs';
import type { IslandBridge } from './types';

export type { IslandBridge, RequestResult } from './types';

/**
 * Type an Alpine data object used inside an Interact island.
 *
 * The object is returned unchanged. Alpine supplies its magics and Interact
 * resolves `$server` from the closest island when the component runs.
 */
export function defineIslandComponent<T extends object>(
  data: T &
    XDataContext &
    ThisType<
      InferInterceptors<T> &
        XDataContext &
        Magics<T> & { $server: IslandBridge }
    >,
): T {
  return data;
}
