import { InferInterceptors, Magics, XDataContext } from "alpinejs";
/**
 * Server-issued file metadata, without temporary paths or file contents.
 */
interface UploadedFileInfo {
  id: string;
  name: string;
  size: number;
}
/**
 * One local selection, with a stable identity throughout transfer and morphing.
 */
interface UploadItem extends UploadedFileInfo {
  status: 'queued' | 'uploading' | 'ready' | 'failed';
  progress: number | null;
}
/**
 * Reactive feedback and explicit controls for one declared upload field.
 */
interface UploadField {
  readonly pending: boolean;
  readonly progress: number | null;
  files: UploadItem[];
  cancel(id?: string): void;
  remove(id?: string): Promise<RequestResult>;
  retry(id?: string): Promise<RequestResult>;
}
/** Reactive feedback without exposing provider credentials. */
interface RealtimeFeedback {
  status: 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  stale: boolean;
  error: string | null;
}
/**
 * Values accepted by the JSON transport, including nested lists and records.
 */
type Json = null | boolean | number | string | Json[] | {
  [key: string]: Json;
};
/**
 * Browser-visible props and state, indexed by their declared PHP property names.
 */
type State = Record<string, Json>;
/**
 * Select accepted requests by action and, optionally, a complete argument tuple.
 *
 * Omitted actions match all requests; null selects synchronization only.
 */
interface RequestTarget {
  action?: string | null;
  args?: Json[];
}
/**
 * Configure visual feedback without delaying execution or submission protection.
 */
interface LoadingTarget extends RequestTarget {
  delay?: number;
}
/**
 * Stable failure categories shared by application markup and request error handlers.
 */
type FailureCode = 'snapshot_expired' | 'session_changed' | 'invalid_snapshot' | 'unauthenticated' | 'csrf_failed' | 'forbidden' | 'invalid_request' | 'upload_too_large' | 'server_error' | 'http_error' | 'network_error' | 'unexpected_redirect' | 'invalid_response' | 'client_error' | 'cancelled';
/**
 * Safe request feedback; retry means a fresh explicit attempt, never automatic replay.
 */
interface RequestFailure {
  readonly code: FailureCode;
  readonly message: string;
  readonly status: number | null;
  readonly recovery: 'retry' | 'reload' | 'authenticate' | 'none';
}
/**
 * A settled request outcome; expected failures are also published through state and events.
 *
 * A redirect result confirms navigation was requested. A renderable 422 response is accepted successfully and supplies field errors separately.
 */
type RequestResult = {
  readonly ok: true;
} | {
  readonly ok: false;
  readonly error: RequestFailure;
};
/**
 * Reactive application API exposed through Alpine's `$server` magic.
 *
 * Editing state creates a draft. Calling sync() or call() sends it through the
 * island's queue; synchronization alone never implies application persistence.
 */
interface IslandBridge {
  realtime: RealtimeFeedback;
  /** Receive a validated, island-scoped provisional message from a custom transport adapter. */
  receiveStream(message: unknown): void;
  uploads: Record<string, UploadField>;
  state: State;
  busy: boolean;
  /**
   * Match queued and executing requests immediately, optionally by exact arguments.
   */
  pending(selector?: string | null | RequestTarget, ...args: Json[]): boolean;
  /**
   * Match continuously pending work after 200 ms, or the target's delay override.
   */
  loading(selector?: string | null | LoadingTarget, ...args: Json[]): boolean;
  /**
   * Application validation feedback returned by the last accepted render.
   */
  errors: Record<string, string[]>;
  /**
   * A transport or protocol failure, separate from application validation.
   */
  error: RequestFailure | null;
  readonly paused: boolean;
  /**
   * Export all current writable values, including synchronized but unsaved drafts.
   */
  exportDraft(): string;
  readonly dirty: boolean;
  /**
   * Synchronize current writable drafts, coalescing with pending synchronization.
   */
  sync(): Promise<RequestResult>;
  /**
   * Queue an explicit action after earlier calls, using validated JSON arguments.
   */
  call(action: string, ...args: Json[]): Promise<RequestResult>;
}
/**
 * Type an Alpine data object used inside an Interact island.
 *
 * The object is returned unchanged. Alpine supplies its magics and Interact
 * resolves `$server` from the closest island when the component runs.
 */
export declare function defineIslandComponent<T extends object>(data: T & XDataContext & ThisType<InferInterceptors<T> & XDataContext & Magics<T> & {
  $server: IslandBridge;
}>): T;
export type { IslandBridge, RequestResult };