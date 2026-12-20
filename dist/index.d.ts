import { C as Uploader, S as UploadedFileInfo, _ as RealtimeOwner, a as Json, b as UploadField, c as RequestFailure, d as State, f as PushMessage, g as RealtimeOptions, h as RealtimeMetadata, i as IslandBridge, l as RequestResult, m as RealtimeGrant, n as FailureCode, o as LoadingTarget, p as RealtimeFeedback, r as Fetcher, s as Patcher, t as defineIslandComponent, u as RequestTarget, v as RealtimeTransport, x as UploadItem, y as TransportCallbacks } from "./shared.js";
import { Alpine } from "alpinejs";
interface Redirect {
  url: string;
  replace: boolean;
  navigate?: boolean;
}
/**
 * Executes accepted browser outcomes without buffering files or replacing normal routing.
 * Native downloads remain independently authorized requests with browser-owned completion.
 */
declare class BrowserEffects {
  /**
   * Offer recovery without discarding drafts until the user accepts a native reload.
   */
  confirmReload(): void;
  /**
   * Reload the current document without replaying an island action.
   */
  reload(): void;
  navigate(target: Redirect): void;
  download(url: string): void;
}
/** Whole-millisecond scheduling and feedback defaults captured by one installation. */
interface TimingDefaults {
  readonly debounce: number;
  readonly pollInterval: number;
  readonly loadingDelay: number;
}
/** Optional JavaScript overrides; explicit control and bridge settings take precedence. */
interface InteractOptions {
  realtime?: RealtimeOptions;
  defaults?: Partial<TimingDefaults>;
}
interface NavigationStore {
  readonly pending: boolean;
  loading(options?: {
    delay?: number;
  }): boolean;
}
interface NavigationDetail {
  url: URL;
  history: boolean;
}
/** Incremental display data accepted by the public receiver, independent of its transport. */
type StreamMessage = {
  version: 1;
  id: string;
} & ({
  type: 'target';
  to: string;
  content: string;
  replace: boolean;
  html: boolean;
} | {
  type: 'event';
  name: string;
  detail: State;
});
/** Original DOM envelope exposed as optional $message listener context. */
type IslandEventMessage = {
  id: string;
  topic: string;
  event: string;
  detail: State;
} | {
  name: string;
  detail: State;
};
/** The operation represented by one accepted queue task. */
type RequestKind = 'action' | 'sync' | 'initialize' | 'upload-stage' | 'upload-remove' | 'restore';
/** Completion describes browser handling, never an exactly-once server guarantee. */
type RequestOutcome = 'success' | 'validation' | 'redirect' | 'failed' | 'cancelled' | 'ignored';
/** Monotonic durations in milliseconds; unentered execution phases are null. */
interface RequestTimings {
  readonly queueMs: number;
  readonly prepareMs: number | null;
  readonly responseMs: number | null;
  readonly applyMs: number | null;
  readonly totalMs: number;
}
interface RequestIdentity {
  readonly requestId: number;
  readonly islandId: string;
  readonly kind: RequestKind;
  readonly action: string | null;
  readonly elapsedMs: number;
  readonly transport: 'fetch' | 'xhr' | null;
  readonly httpStatus: number | null;
}
/** Detached, read-only observations with no request bodies or original exceptions. */
type RequestLifecycleDetail = RequestIdentity & ({
  readonly phase: 'queued';
} | {
  readonly phase: 'started';
} | {
  readonly phase: 'response';
} | {
  readonly phase: 'applied';
  readonly rendered: boolean;
  readonly outcome: 'success' | 'validation';
} | {
  readonly phase: 'finished';
  readonly outcome: RequestOutcome;
  readonly stage: 'queue' | 'prepare' | 'response' | 'apply';
  readonly failure: RequestFailure | null;
  readonly timings: RequestTimings;
});
type RequestEvents = { [Detail in RequestLifecycleDetail as `interact:request-${Detail['phase']}`]: CustomEvent<Detail>; };
declare global {
  interface HTMLElementEventMap {
    'interact:request-queued': RequestEvents['interact:request-queued'];
    'interact:request-started': RequestEvents['interact:request-started'];
    'interact:request-response': RequestEvents['interact:request-response'];
    'interact:request-applied': RequestEvents['interact:request-applied'];
    'interact:request-finished': RequestEvents['interact:request-finished'];
  }
  interface DocumentEventMap {
    'interact:request-queued': RequestEvents['interact:request-queued'];
    'interact:request-started': RequestEvents['interact:request-started'];
    'interact:request-response': RequestEvents['interact:request-response'];
    'interact:request-applied': RequestEvents['interact:request-applied'];
    'interact:request-finished': RequestEvents['interact:request-finished'];
  }
  interface WindowEventMap {
    'interact:request-queued': RequestEvents['interact:request-queued'];
    'interact:request-started': RequestEvents['interact:request-started'];
    'interact:request-response': RequestEvents['interact:request-response'];
    'interact:request-applied': RequestEvents['interact:request-applied'];
    'interact:request-finished': RequestEvents['interact:request-finished'];
  }
}
/**
 * Owns transport registration and connection sharing within one Alpine installation.
 *
 * Groups respect the authorization endpoint's count and byte limits, including renewed
 * proofs. Tabs and middleware endpoints retain separate authorization. No connection
 * registry or provider credential is stored globally or in persistent browser storage.
 */
declare class RealtimeCoordinator {
  private readonly transports;
  private readonly scopes;
  constructor(options?: RealtimeOptions);
  /** Register a provider before its first island joins a shared connection. */
  registerTransport(name: string, transport: RealtimeTransport): void;
  /** Join an endpoint/CSRF scope and return reference-counted member operations. */
  join(owner: RealtimeOwner, metadata: RealtimeMetadata, csrf: string): {
    current(): RealtimeMetadata;
    update(metadata: RealtimeMetadata): void;
    dispose(): void;
  };
  /** Select capacity without interrupting grants belonging to other groups. */
  private select;
  /** Measure the exact outgoing record with the candidate proof replacing its old value. */
  private fits;
  /** Move only a growing member when its current authorization batch no longer fits. */
  private place;
  /** Release group resources without removing the scope while members migrate. */
  private release;
}
interface Target {
  element: HTMLElement;
  observer: MutationObserver;
  dirty: boolean;
  name: string;
  html: boolean;
  prefix: string;
  update: (fragment: DocumentFragment, replace: boolean) => void;
}
/**
 * Owns display targets for one island and validates adapter data before touching the DOM.
 *
 * Transport adapters may deliver only provisional display messages. Signed state and
 * terminal request results remain exclusive to the normal request lifecycle.
 */
declare class StreamReceiver {
  private readonly root;
  private readonly active;
  private readonly targets;
  /** Bind message delivery to this island and its disposal state. */
  constructor(root: HTMLElement, active: () => boolean);
  /** Register a display-only target with the host Alpine instance's lifecycle operation. */
  bind(element: HTMLElement, name: string, modifiers: string[], prefix: string, update: Target['update']): () => void;
  /** Accept a normalized adapter message for this island, ignoring removed targets. */
  receive(value: unknown): void;
  /** Release target closures on island disposal, including adapters retaining an old bridge. */
  dispose(): void;
  /** Check surrounding ownership even when the verified target content is unchanged. */
  private assertAncestors;
  /** Reject executable markup, controls, and runtime regions before insertion or replacement. */
  private assertDisplay;
}
/**
 * Native controls supported by declarative island model bindings.
 */
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/**
 * A validated writable path and its explicit server synchronization policy.
 */
type ModelBinding = {
  path: string;
  timing: 'defer' | 'live' | 'blur' | 'change';
  delay: number;
  /** Whether the directive explicitly requests debounce, including for selections. */
  explicitDebounce: boolean;
};
/**
 * Access an application wrapper's public Alpine model without relying on Alpine internals.
 *
 * Reads are synchronous so submitting in the same turn as a widget edit captures
 * the latest value. Copies prevent mutable widget values from aliasing island drafts.
 */
interface CustomModel {
  read(): Json | undefined;
  write(value: Json | undefined): void;
}
/**
 * The interval and optional viewport restriction for one island's polling declaration.
 */
type PollBinding = {
  interval: number;
  visible: boolean;
};
/** Request lifecycle hooks owned by the installation's parent/child coordinator. */
interface CompositionHooks {
  /** Read the client's detached request snapshot without mutating it. */
  begin(action: string | null, sent: State): void;
  /** Return authoritative bound-path overrides without replacing unrelated map fields. */
  preserve(incoming: State): State;
  capture(): void;
  flush(sent: State): void;
  accepted(replacement?: HTMLElement): void;
  updates(): State;
  dispose(): void;
}
/**
 * Coordinates browser drafts and server renders for one interactive island.
 *
 * Bindings own native controls, the queue owns request order, and transport validates
 * server envelopes. This coordinator reconciles accepted state with newer local edits
 * and exposes the reactive bridge used by Alpine's `$server` magic.
 */
export declare class IslandClient {
  readonly root: HTMLElement;
  private readonly patch;
  private readonly reactive;
  private readonly fetcher;
  private readonly uploader;
  private readonly effects;
  readonly defaults: TimingDefaults;
  /** @internal Parent/child lifecycle integration, installed with the Alpine plugin. */
  composition: CompositionHooks | undefined;
  private parentTicket;
  readonly bridge: IslandBridge;
  readonly streams: StreamReceiver;
  private readonly metadata;
  private readonly controls;
  private readonly queue;
  private readonly requests;
  private readonly lifetime;
  private readonly disposePagination;
  private snapshot;
  private mounted;
  private initializing;
  private trigger;
  private baseline;
  private writable;
  private disposed;
  private leaving;
  private readonly activity;
  private poller;
  private realtime;
  private actionEvents;
  private uploads;
  private readonly url;
  private urlTarget;
  /** Connect subscription ownership to this installation's shared provider connections. */
  attachRealtime(coordinator: RealtimeCoordinator): void;
  /** Recheck background refresh eligibility from the installation's Alpine effect. */
  flushRealtime(): void;
  /** @internal Read loading status without exposing initialization controls on the public bridge. */
  isMounted(): boolean;
  /** @internal Check explicit writable ownership before connecting a model source or target. */
  canModel(path: string): boolean;
  /** @internal Read the last accepted value for cross-island draft reconciliation. */
  modelBaseline(path: string): Json | undefined;
  /** @internal Capture bound controls synchronously before an owning parent's submission. */
  captureModels(): void;
  /** @internal Refresh native controls after a shared draft changes. */
  refreshModels(): void;
  /** @internal Retain the latest capability until a child request accepts that exact ticket. */
  receiveParentInputs(ticket: string): void;
  /** @internal Route malformed relationships through ordinary client feedback. */
  compositionFailed(cause: unknown): void;
  /** Refresh request context after a compatible layout region survives a page visit. */
  refreshContext(incoming: HTMLElement): void;
  /**
   * Initialize the bridge and request-scoped collaborators from PHP-rendered metadata.
   *
   * @param root The DOM root owned by this island.
   * @param patch A morph operation that preserves the root and independently owned children.
   * @param reactive The reactivity wrapper provided by the application's Alpine instance.
   * @param fetcher The replaceable HTTP boundary, defaulting to native fetch.
   */
  constructor(root: HTMLElement, patch: Patcher, reactive: <T extends object>(value: T) => T, fetcher?: Fetcher, uploader?: Uploader, effects?: BrowserEffects, defaults?: TimingDefaults);
  /**
   * Build transfer handles from declarations available only after a real mount.
   */
  private createUploads;
  /**
   * Register a native model for the lifetime managed by its Alpine directive.
   */
  bindModel(control: Control, binding: ModelBinding): () => void;
  /** Bind a native name through the same ownership, draft, and upload workflows. */
  bindNamedModel(control: Control, modifiers: string[], debounce: number, prefix: string): () => void;
  /**
   * Bind native names to an array draft without changing submission behavior.
   */
  bindForm(form: HTMLFormElement, binding: ModelBinding, prefix: string): () => void;
  /**
   * Connect an application-owned Alpine value to the existing model coordinator.
   */
  bindCustomModel(element: HTMLElement, binding: ModelBinding, source: CustomModel): () => void;
  /**
   * Capture an observed custom value using the same failure feedback as native edits.
   */
  customChanged(element: HTMLElement): void;
  /**
   * Register a scoped submission expression without exposing scheduling services.
   */
  bindSubmit(form: HTMLFormElement, attribute: string, expression: string, evaluate: (event: Event) => unknown): () => void;
  /**
   * Register one managed polling declaration within this island's ownership boundary.
   */
  bindPoll(element: HTMLElement, binding: PollBinding, evaluate: () => unknown): () => void;
  /**
   * Dispose owned bindings and unsent work, and abort the browser's active fetch.
   *
   * Aborting fetch does not establish whether the server executed an action.
   */
  dispose(): void;
  /**
   * Preserve explicit edits and feedback before allowing a background expression to run.
   */
  private canPoll;
  /**
   * Settle application calls without requiring error callbacks in ordinary templates.
   *
   * The queue publishes failures before this result settles. Detached islands report
   * cancellation only to their callers, without resurrecting removed UI feedback.
   */
  private request;
  /**
   * Route a synchronization or action through the request queue and settled feedback.
   */
  private sendRequest;
  /**
   * Flush scheduled debounce timers before routing all bridge calls through one queue.
   */
  private enqueue;
  /**
   * Submit the current draft and apply a verified response while the island still exists.
   */
  private execute;
  /**
   * Morph accepted markup, restore newer drafts and selection, then dispatch response effects.
   */
  private apply;
  /** Register accepted declarations once the island has an initialized action capability. */
  private listenForEvents;
  /**
   * Restore one complete URL selection without capturing or discarding unrelated drafts.
   */
  private restoreUrl;
  /** Attach observations only when the queue accepts a distinct task. */
  private enqueueTask;
  /**
   * Publish a request failure through reactive feedback and a native browser event.
   */
  private failed;
}
/**
 * Install island discovery, keyed morphing, and the reactive `$server` bridge.
 *
 * Register this plugin before starting the application's Alpine instance. Repeated
 * installation on the same instance is ignored; the host remains responsible for startup.
 *
 * @example
 * ```ts
 * Alpine.plugin(interact);
 * Alpine.start();
 * ```
 */
export default function install(Alpine: Alpine): void;
/** Create an Alpine plugin whose optional browser defaults override built-in timing. */
export declare function createInteract(options?: InteractOptions): (Alpine: Alpine) => void;
export { type FailureCode, type InteractOptions, type IslandBridge, type IslandEventMessage, type LoadingTarget, type NavigationDetail, type NavigationStore, type PushMessage, type RealtimeFeedback, type RealtimeGrant, type RealtimeOptions, type RealtimeTransport, type RequestFailure, type RequestKind, type RequestLifecycleDetail, type RequestOutcome, type RequestResult, type RequestTarget, type RequestTimings, type StreamMessage, type TransportCallbacks, type UploadField, type UploadItem, type UploadedFileInfo, type Uploader, defineIslandComponent };