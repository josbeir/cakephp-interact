import { InferInterceptors, Magics, XDataContext } from "alpinejs";
/**
 * Server-issued file metadata, without temporary paths or file contents.
 */
export interface UploadedFileInfo {
  id: string;
  name: string;
  size: number;
}
/**
 * One local selection, with a stable identity throughout transfer and morphing.
 */
export interface UploadItem extends UploadedFileInfo {
  status: 'queued' | 'uploading' | 'ready' | 'failed';
  progress: number | null;
}
/**
 * Reactive feedback and explicit controls for one declared upload field.
 */
export interface UploadField {
  readonly pending: boolean;
  readonly progress: number | null;
  files: UploadItem[];
  cancel(id?: string): void;
  remove(id?: string): Promise<RequestResult>;
  retry(id?: string): Promise<RequestResult>;
}
/**
 * Replaceable boundary for controlled progress and cancellation tests.
 */
export type Uploader = (endpoint: string, csrf: string, payload: unknown, file: File, signal: AbortSignal, progress: (value: number | null) => void) => Promise<Response>;
/** Delivery policy exported after application authorization. */
interface Subscription {
  topic: string;
  mode: 'refresh' | 'event' | 'stream';
  event: string | null;
  private: boolean;
}
/** Subscription-only proof and the server-owned authorization endpoint. */
export interface RealtimeMetadata {
  lease: string;
  endpoint: string;
  subscriptions: Subscription[];
}
/** Reactive feedback without exposing provider credentials. */
export interface RealtimeFeedback {
  status: 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  stale: boolean;
  error: string | null;
}
/** Provider-neutral message routed by exact topic, independently of island IDs. */
export interface PushMessage {
  version: 1;
  id: string;
  topic: string;
  event: string;
  detail: Record<string, Json>;
  display?: {
    type: 'target';
    to: string;
    content: string;
    replace: boolean;
    html: boolean;
  };
}
/** Expiring connection data interpreted only by its registered transport. */
export interface RealtimeGrant {
  driver: string;
  data: Record<string, unknown>;
  expires: number;
}
/** Transport events are scoped to one connection generation by the coordinator. */
export interface TransportCallbacks {
  receive(message: unknown): void;
  status(status: RealtimeFeedback['status'], error?: string): void;
}
/** A provider owns connection/reconnection mechanics and returns deterministic cleanup. */
export type RealtimeTransport = (grant: RealtimeGrant, callbacks: TransportCallbacks) => () => void;
/** Optional application-owned transports supplement the bundled Mercure adapter. */
export interface RealtimeOptions {
  transports?: Record<string, RealtimeTransport>;
}
/** The coordinator routes validated messages without coupling to DOM or Alpine. */
export interface RealtimeOwner {
  readonly id: string;
  readonly feedback: RealtimeFeedback;
  receive(message: PushMessage, subscriptions: Subscription[]): void;
  invalidate(): void;
}
/**
 * Values accepted by the JSON transport, including nested lists and records.
 */
export type Json = null | boolean | number | string | Json[] | {
  [key: string]: Json;
};
/**
 * Browser-visible props and state, indexed by their declared PHP property names.
 */
export type State = Record<string, Json>;
/**
 * Select accepted requests by action and, optionally, a complete argument tuple.
 *
 * Omitted actions match all requests; null selects synchronization only.
 */
export interface RequestTarget {
  action?: string | null;
  args?: Json[];
}
/**
 * Configure visual feedback without delaying execution or submission protection.
 */
export interface LoadingTarget extends RequestTarget {
  delay?: number;
}
/**
 * Stable failure categories shared by application markup and request error handlers.
 */
export type FailureCode = 'snapshot_expired' | 'session_changed' | 'invalid_snapshot' | 'unauthenticated' | 'csrf_failed' | 'forbidden' | 'invalid_request' | 'upload_too_large' | 'server_error' | 'http_error' | 'network_error' | 'unexpected_redirect' | 'invalid_response' | 'client_error' | 'cancelled';
/**
 * Safe request feedback; retry means a fresh explicit attempt, never automatic replay.
 */
export interface RequestFailure {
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
export type RequestResult = {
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
export interface IslandBridge {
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
 * Replaceable HTTP boundary used by the runtime and controlled transport tests.
 */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
/**
 * Morph markup while retaining the owned root, local Alpine state, and child islands.
 */
export type Patcher = (root: HTMLElement, replacement: HTMLElement) => void;
/**
 * Type an Alpine data object used inside an Interact island.
 *
 * The object is returned unchanged. Alpine supplies its magics and Interact
 * resolves `$server` from the closest island when the component runs.
 */
export declare function defineIslandComponent<T extends object>(data: T & XDataContext & ThisType<InferInterceptors<T> & XDataContext & Magics<T> & {
  $server: IslandBridge;
}>): T;
export {};