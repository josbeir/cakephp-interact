import morph from "@alpinejs/morph";
import { createParser } from "eventsource-parser";
import { defineIslandComponent } from "./component.js";

// resources/ts/state/values.ts
/**
* Exclude property names that could traverse or mutate object prototypes.
*/
const forbidden = /* @__PURE__ */ new Set([
	"__proto__",
	"prototype",
	"constructor"
]);
/** Keep numeric transport within the same finite, lossless integer range as PHP. */
function jsonNumber(value) {
	return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
}
/**
* Recognize plain records without accepting class instances or arrays.
*/
function record(value) {
	return typeof value === "object" && value !== null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
/**
* Check the finite JSON value vocabulary and reject unsafe keys or excessive nesting.
*
* This guard validates without coercing dates, functions, non-finite numbers, or objects.
*/
function json(value, depth = 0) {
	if (depth > 32) return false;
	if (value === null || typeof value === "string" || typeof value === "boolean") return true;
	if (typeof value === "number") return jsonNumber(value);
	if (Array.isArray(value)) return value.every((entry) => json(entry, depth + 1));
	return record(value) && Object.entries(value).every(([key, entry]) => !forbidden.has(key) && json(entry, depth + 1));
}
/**
* Require a plain property record containing only supported JSON values.
*/
function state(value) {
	return record(value) && json(value);
}
/**
* Copy validated state through JSON without sharing mutable nested values.
*
* @throws Error When the draft contains unsupported transport values.
*/
function clone(value) {
	if (!state(value)) throw new Error("Invalid state.");
	const decoded = JSON.parse(JSON.stringify(value));
	if (!state(decoded)) throw new Error("Invalid state.");
	return decoded;
}
/**
* Compare transport values while keeping missing values distinct from explicit null.
*
* Objects are traversed even at identical references so Alpine tracks nested edits.
*/
function equal(left, right) {
	if ((left === null || typeof left !== "object") && (right === null || typeof right !== "object")) return left === right;
	return JSON.stringify(left) === JSON.stringify(right);
}

// resources/ts/streaming/sse.ts
const maxDataBytes = 1048576;
/**
* Decodes bounded UTF-8 SSE messages without reconnecting or replaying actions.
*
* The shared PHP/browser limit applies to encoded event data. The parser owns
* framing and optional fields; incomplete trailing messages are discarded.
*/
var SseDecoder = class {
	decoder = new TextDecoder("utf-8", {
		fatal: true,
		ignoreBOM: true
	});
	encoder = new TextEncoder();
	parser;
	constructor(receive) {
		this.parser = createParser({
			maxBufferSize: 1048582,
			onEvent: ({ event, data, id }) => {
				if (this.encoder.encode(data).byteLength > maxDataBytes) throw new Error("Stream message exceeds the size limit.");
				if (id === void 0) receive(event || "message", data);
				else receive(event || "message", data, id);
			},
			onError(error) {
				if (error.type === "max-buffer-size-exceeded") throw error;
			}
		});
	}
	/** Consume bytes without assuming network chunks are complete characters or messages. */
	push(bytes) {
		this.parser.feed(this.decoder.decode(bytes, { stream: true }));
	}
	/** Validate trailing UTF-8 and discard messages lacking a terminating blank line. */
	finish() {
		this.parser.feed(this.decoder.decode());
		this.parser.reset();
	}
};

// resources/ts/streaming/messages.ts
/** Require the same bounded JSON vocabulary and identifiers as PHP streaming actions. */
function streamMessage(value) {
	if (!record(value) || value.version !== 1 || typeof value.id !== "string") return false;
	if (value.type === "event") return identifier$1(value.name) && state(value.detail);
	return value.type === "target" && identifier$1(value.to) && typeof value.content === "string" && typeof value.replace === "boolean" && typeof value.html === "boolean";
}
/** Recognize literal names, never Alpine expressions or selectors. */
function identifier$1(value) {
	return typeof value === "string" && /^[a-z][a-z0-9:-]*$/.test(value);
}

// resources/ts/realtime/protocol.ts
/** Encode the subscription endpoint's versioned lease record. */
function authorizationBody(leases) {
	return JSON.stringify({
		version: 1,
		leases: Object.fromEntries(leases)
	});
}
/** Match both server request limits, including JSON escaping and UTF-8 bytes. */
function authorizationFits(leases) {
	return leases.size <= 64 && new TextEncoder().encode(authorizationBody(leases)).length <= 1048576;
}
/** Exact topic validation mirrors the publishing boundary, including wildcard rejection. */
function topic(value) {
	return typeof value === "string" && value.length > 0 && value !== "*" && new TextEncoder().encode(value).length <= 2048 && !Array.from(value).some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127);
}
/** Validate server-generated delivery declarations before allocating connections. */
function subscriptions(value) {
	return Array.isArray(value) && value.length <= 128 && value.every((entry) => record(entry) && topic(entry.topic) && [
		"refresh",
		"event",
		"stream"
	].includes(String(entry.mode)) && (entry.event === null || identifier$1(entry.event)) && typeof entry.private === "boolean");
}
/** Require a same-origin grant endpoint; provider URLs are validated by the transport. */
function realtimeMetadata(value) {
	if (!record(value) || typeof value.lease !== "string" || !value.lease || typeof value.endpoint !== "string" || !subscriptions(value.subscriptions)) return false;
	try {
		return new URL(value.endpoint, window.location.href).origin === window.location.origin;
	} catch {
		return false;
	}
}
/** Validate the common grant without interpreting provider-specific data. */
function realtimeGrant(value) {
	return record(value) && identifier$1(value.driver) && record(value.data) && typeof value.expires === "number" && Number.isSafeInteger(value.expires) && value.expires > Date.now() / 1e3;
}
/** Push is restricted to notifications and the existing provisional display vocabulary. */
function pushMessage(value) {
	return record(value) && value.version === 1 && typeof value.id === "string" && /^[a-zA-Z0-9:_-]{1,128}$/.test(value.id) && topic(value.topic) && identifier$1(value.event) && state(value.detail) && (value.display === void 0 || record(value.display) && streamMessage({
		...value.display,
		version: 1,
		id: "receiving-island"
	}) && value.display.type === "target");
}

// resources/ts/realtime/mercure.ts
/** Consume Mercure 1.x with tab-local bearer credentials and explicit connection cleanup. */
const mercureTransport = (grant, callbacks) => {
	const data = grant.data;
	if (typeof data.url !== "string" || typeof data.token !== "string" || !data.token || !Array.isArray(data.topics) || !data.topics.every(topic)) throw new Error("Invalid Mercure connection data.");
	const url = new URL(data.url, window.location.href);
	if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Invalid Mercure hub URL.");
	url.searchParams.delete("match");
	for (const value of data.topics) url.searchParams.append("match", value);
	const token = data.token;
	const lifetime = new AbortController();
	let cursor;
	async function connect() {
		let failures = 0;
		while (!lifetime.signal.aborted) try {
			if (cursor !== void 0) url.searchParams.set("last_event_id", cursor);
			const response = await fetch(url, {
				headers: {
					Accept: "text/event-stream",
					Authorization: `Bearer ${token}`
				},
				credentials: "omit",
				cache: "no-store",
				redirect: "error",
				signal: lifetime.signal
			});
			if (!response.ok) {
				if (response.status < 500) throw new Error("Mercure authorization failed.");
				throw new TypeError("Mercure unavailable.");
			}
			if (!response.headers.get("content-type")?.includes("text/event-stream") || !response.body) throw new Error("Invalid Mercure response.");
			callbacks.status("connected");
			failures = 0;
			const decoder = new SseDecoder((_event, json, id) => {
				const message = JSON.parse(json);
				if (!record(message)) throw new Error("Invalid Mercure message.");
				callbacks.receive(message);
				if (id !== void 0) cursor = id;
			});
			const reader = response.body.getReader();
			try {
				while (!lifetime.signal.aborted) {
					const part = await reader.read();
					if (part.done) break;
					decoder.push(part.value);
				}
				decoder.finish();
			} finally {
				await reader.cancel().catch(() => {});
				reader.releaseLock();
			}
			if (!lifetime.signal.aborted) throw new TypeError("Mercure disconnected.");
		} catch (cause) {
			if (lifetime.signal.aborted) return;
			if (!(cause instanceof TypeError)) {
				callbacks.status("error", "Realtime connection failed.");
				return;
			}
			callbacks.status("reconnecting");
			const delay = Math.min(3e4, 500 * 2 ** Math.min(failures++, 6)) * (.75 + Math.random() * .5);
			await new Promise((resolve) => {
				const abort = () => {
					clearTimeout(timer);
					resolve();
				};
				const timer = setTimeout(() => {
					lifetime.signal.removeEventListener("abort", abort);
					resolve();
				}, delay);
				lifetime.signal.addEventListener("abort", abort, { once: true });
			});
		}
	}
	connect();
	return () => lifetime.abort();
};

// resources/ts/realtime/connection.ts
/**
* Shares one provider connection across authorized islands in one endpoint/CSRF scope.
*
* Grant generations reject obsolete renewals, while each owner keeps independent delivery
* policy. Removing or rejecting one owner does not disconnect unrelated subscriptions.
*/
var RealtimeConnection = class {
	endpoint;
	csrf;
	transports;
	renewed;
	members = /* @__PURE__ */ new Map();
	generation = 0;
	active = 0;
	scheduled = false;
	requesting = false;
	close;
	renewal;
	expiry;
	seen = /* @__PURE__ */ new Set();
	lifetime = new AbortController();
	/** Let the coordinator regroup renewed proofs before opening their combined grant. */
	constructor(endpoint, csrf, transports, renewed = () => {}) {
		this.endpoint = endpoint;
		this.csrf = csrf;
		this.transports = transports;
		this.renewed = renewed;
	}
	/** Register a member, reconnecting only when the effective declarations change. */
	update(owner, metadata) {
		const previous = this.members.get(owner.id);
		this.members.set(owner.id, {
			owner,
			metadata
		});
		if (!previous || JSON.stringify(previous.metadata.subscriptions) !== JSON.stringify(metadata.subscriptions) || this.requesting && previous.metadata.lease !== metadata.lease || owner.feedback.status === "error") this.schedule();
	}
	/** Release a member and rebuild the shared subscription set if it still has owners. */
	remove(id) {
		if (!this.members.delete(id)) return;
		this.schedule();
	}
	/** Abort grant requests, connection readers, and both credential timers. */
	dispose() {
		this.lifetime.abort();
		this.generation++;
		this.disconnect();
		clearTimeout(this.renewal);
		clearTimeout(this.expiry);
		this.members.clear();
	}
	/** Coalesce same-turn island registration into one authorization request. */
	schedule() {
		this.generation++;
		clearTimeout(this.renewal);
		if (this.scheduled || this.lifetime.signal.aborted) return;
		this.scheduled = true;
		queueMicrotask(() => {
			this.scheduled = false;
			this.authorize();
		});
	}
	async authorize() {
		if (this.requesting || this.lifetime.signal.aborted) return;
		if (!this.members.size) {
			this.disconnect();
			clearTimeout(this.expiry);
			return;
		}
		const generation = this.generation;
		const leases = /* @__PURE__ */ new Map();
		for (const [id, member] of this.members) {
			leases.set(id, member.metadata.lease);
			if (!this.close) member.owner.feedback.status = "connecting";
		}
		if (!authorizationFits(leases)) {
			this.fail("Realtime authorization request is too large.");
			return;
		}
		this.requesting = true;
		try {
			const response = await fetch(this.endpoint, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json",
					Interact: "true",
					"X-CSRF-Token": this.csrf
				},
				credentials: "same-origin",
				redirect: "error",
				signal: this.lifetime.signal,
				body: authorizationBody(leases)
			});
			if (!response.ok) throw new Error("Realtime authorization failed.");
			const value = await response.json();
			if (this.lifetime.signal.aborted || generation !== this.generation) return;
			if (!record(value) || value.version !== 1 || !record(value.islands)) throw new Error("Invalid realtime authorization response.");
			const results = value.islands;
			for (const [id, member] of this.members) {
				const result = results[id];
				if (!record(result) || typeof result.lease !== "string" || !subscriptions(result.subscriptions)) {
					member.owner.feedback.status = "error";
					member.owner.feedback.error = "Subscription authorization failed.";
					member.metadata = {
						...member.metadata,
						subscriptions: []
					};
					continue;
				}
				member.metadata = {
					...member.metadata,
					lease: result.lease,
					subscriptions: result.subscriptions
				};
				if (!result.subscriptions.length) {
					member.owner.feedback.status = "disabled";
					member.owner.feedback.error = null;
					member.owner.feedback.stale = false;
				}
			}
			this.renewed(new Map([...this.members].map(([id, member]) => [id, member.metadata])));
			if (generation !== this.generation) return;
			this.disconnect();
			clearTimeout(this.expiry);
			if (value.grant === null) return;
			if (!realtimeGrant(value.grant)) throw new Error("Invalid realtime grant.");
			const transport = this.transports.get(value.grant.driver);
			if (!transport) throw new Error("Realtime transport is not registered.");
			const active = ++this.active;
			this.close = transport(value.grant, {
				receive: (message) => {
					if (active !== this.active || this.lifetime.signal.aborted) return;
					if (!pushMessage(message)) {
						this.fail("Invalid realtime message.");
						return;
					}
					const key = `${message.topic}\0${message.id}`;
					if (this.seen.has(key)) return;
					this.seen.add(key);
					if (this.seen.size > 512) {
						const oldest = this.seen.values().next().value;
						if (oldest !== void 0) this.seen.delete(oldest);
					}
					for (const member of this.members.values()) {
						const matches = member.metadata.subscriptions.filter((entry) => entry.topic === message.topic && (entry.event === null || entry.event === message.event));
						if (matches.length) try {
							member.owner.receive(message, matches);
						} catch {
							member.owner.feedback.error = "Realtime display update failed.";
						}
					}
				},
				status: (status, error) => {
					if (active !== this.active || this.lifetime.signal.aborted) return;
					for (const member of this.members.values()) {
						if (!member.metadata.subscriptions.length) continue;
						member.owner.feedback.status = status;
						member.owner.feedback.error = error ?? null;
						if (status === "connected" && member.metadata.subscriptions.some((entry) => entry.mode === "refresh")) member.owner.invalidate();
					}
				}
			});
			const lifetime = value.grant.expires * 1e3 - Date.now();
			clearTimeout(this.expiry);
			this.expiry = setTimeout(() => this.fail("Realtime authorization expired."), lifetime);
			this.renewal = setTimeout(() => this.schedule(), Math.max(100, lifetime - 6e4));
		} catch {
			if (!this.lifetime.signal.aborted && generation === this.generation) {
				if (!this.close) this.fail("Realtime authorization failed.");
				this.renewal = setTimeout(() => this.schedule(), 5e3);
			}
		} finally {
			this.requesting = false;
			if (!this.lifetime.signal.aborted && generation !== this.generation) this.schedule();
		}
	}
	disconnect() {
		this.active++;
		this.close?.();
		this.close = void 0;
	}
	fail(error) {
		this.disconnect();
		for (const member of this.members.values()) {
			if (!member.metadata.subscriptions.length) continue;
			member.owner.feedback.status = "error";
			member.owner.feedback.error = error;
		}
	}
};

// resources/ts/realtime/coordinator.ts
/**
* Owns transport registration and connection sharing within one Alpine installation.
*
* Groups respect the authorization endpoint's count and byte limits, including renewed
* proofs. Tabs and middleware endpoints retain separate authorization. No connection
* registry or provider credential is stored globally or in persistent browser storage.
*/
var RealtimeCoordinator = class {
	transports = /* @__PURE__ */ new Map([["mercure", mercureTransport]]);
	scopes = /* @__PURE__ */ new Map();
	constructor(options = {}) {
		for (const [name, transport] of Object.entries(options.transports ?? {})) this.registerTransport(name, transport);
	}
	/** Register a provider before its first island joins a shared connection. */
	registerTransport(name, transport) {
		if (!/^[a-z][a-z0-9:-]*$/.test(name) || typeof transport !== "function") throw new Error("Invalid realtime transport registration.");
		this.transports.set(name, transport);
	}
	/** Join an endpoint/CSRF scope and return reference-counted member operations. */
	join(owner, metadata, csrf) {
		const endpoint = new URL(metadata.endpoint, window.location.href).href;
		const key = JSON.stringify([endpoint, csrf]);
		const scope = this.scopes.get(key) ?? {
			endpoint,
			csrf,
			groups: /* @__PURE__ */ new Set()
		};
		this.scopes.set(key, scope);
		const group = this.select(scope, owner.id, metadata);
		const member = {
			owner,
			metadata,
			group
		};
		group.members.set(owner.id, member);
		group.connection.update(owner, metadata);
		let disposed = false;
		return {
			current: () => member.metadata,
			update: (next) => {
				if (!disposed) this.place(scope, member, next);
			},
			dispose: () => {
				if (disposed) return;
				disposed = true;
				this.release(scope, member);
				if (!scope.groups.size) this.scopes.delete(key);
			}
		};
	}
	/** Select capacity without interrupting grants belonging to other groups. */
	select(scope, id, metadata) {
		const available = [...scope.groups].find((group) => this.fits(group, id, metadata));
		if (available) return available;
		const group = {
			members: /* @__PURE__ */ new Map(),
			connection: new RealtimeConnection(scope.endpoint, scope.csrf, this.transports, (renewed) => {
				for (const [id, metadata] of renewed) {
					const member = group.members.get(id);
					if (member) member.metadata = metadata;
				}
				for (const member of [...group.members.values()]) {
					if (group.members.size < 2 || this.fits(group, member.owner.id, member.metadata)) break;
					this.place(scope, member, member.metadata);
				}
			})
		};
		scope.groups.add(group);
		return group;
	}
	/** Measure the exact outgoing record with the candidate proof replacing its old value. */
	fits(group, id, metadata) {
		const leases = new Map([...group.members].map(([id, member]) => [id, member.metadata.lease]));
		leases.set(id, metadata.lease);
		return authorizationFits(leases);
	}
	/** Move only a growing member when its current authorization batch no longer fits. */
	place(scope, member, metadata) {
		if (!this.fits(member.group, member.owner.id, metadata)) {
			this.release(scope, member);
			member.group = this.select(scope, member.owner.id, metadata);
			member.group.members.set(member.owner.id, member);
		}
		member.metadata = metadata;
		member.group.connection.update(member.owner, metadata);
	}
	/** Release group resources without removing the scope while members migrate. */
	release(scope, member) {
		const group = member.group;
		group.members.delete(member.owner.id);
		group.connection.remove(member.owner.id);
		if (!group.members.size) {
			group.connection.dispose();
			scope.groups.delete(group);
		}
	}
};

// resources/ts/effects/browser.ts
/** Validate server destinations before applying markup, state, or browser effects. */
function destination(value, sameOrigin = false) {
	if (typeof value !== "string" || !value || value.split("").some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127 || character === "\\")) return false;
	if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return false;
	try {
		const url = new URL(value, window.location.href);
		return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && (!sameOrigin || url.origin === window.location.origin);
	} catch {
		return false;
	}
}
function redirect(value) {
	return record(value) && (Object.keys(value).length === 2 || Object.keys(value).length === 3 && typeof value.navigate === "boolean") && destination(value.url) && typeof value.replace === "boolean";
}
/**
* Executes accepted browser outcomes without buffering files or replacing normal routing.
* Native downloads remain independently authorized requests with browser-owned completion.
*/
var BrowserEffects = class {
	/**
	* Offer recovery without discarding drafts until the user accepts a native reload.
	*/
	confirmReload() {
		if (window.confirm("This page has expired.\nReload this page? Unsaved changes will be lost.\nChoose Cancel to keep this page open and copy your work.")) this.reload();
	}
	/**
	* Reload the current document without replaying an island action.
	*/
	reload() {
		window.location.reload();
	}
	navigate(target) {
		const current = new URL(window.location.href);
		const next = new URL(target.url, current);
		const fragmentNavigation = next.origin === current.origin && next.pathname === current.pathname && next.search === current.search && (next.hash !== "" || current.hash !== "");
		window.location[target.replace ? "replace" : "assign"](target.url);
		if (fragmentNavigation) window.location.reload();
	}
	download(url) {
		const link = document.createElement("a");
		link.href = url;
		link.download = "";
		document.body.append(link);
		try {
			link.click();
		} finally {
			link.remove();
		}
	}
};

// resources/ts/configuration.ts
const defaultTiming = Object.freeze({
	debounce: 250,
	pollInterval: 5e3,
	loadingDelay: 200
});
/**
* Normalize unknown configuration before any Alpine integrations are registered.
* @throws Error When options contain unknown keys, invalid types, or out-of-range timings.
*/
function timingDefaults(value = {}) {
	if (!record(value) || Object.keys(value).some((key) => key !== "defaults" && key !== "realtime")) throw new Error("Invalid Interact configuration.");
	const defaults = "defaults" in value ? value.defaults : {};
	if (!record(defaults) || Object.keys(defaults).some((key) => ![
		"debounce",
		"pollInterval",
		"loadingDelay"
	].includes(key))) throw new Error("Invalid Interact browser defaults.");
	return Object.freeze({
		debounce: duration("debounce" in defaults ? defaults.debounce : defaultTiming.debounce, 0, 6e4),
		pollInterval: duration("pollInterval" in defaults ? defaults.pollInterval : defaultTiming.pollInterval, 1, 0x7fffffff),
		loadingDelay: duration("loadingDelay" in defaults ? defaults.loadingDelay : defaultTiming.loadingDelay, 0, 6e4)
	});
}
function duration(value, minimum, maximum) {
	if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > maximum) throw new Error("Invalid Interact timing in milliseconds.");
	return value;
}

// resources/ts/navigation/registry.ts
const services = /* @__PURE__ */ new WeakMap();
/** Install one document owner without coupling island clients to Alpine's page lifecycle. */
function registerNavigation(host, service) {
	services.set(host, service);
	return () => {
		if (services.get(host) === service) services.delete(host);
	};
}
function navigation(host) {
	return services.get(host);
}
/** Enhanced outcomes share the controller; unsupported installations retain native redirects. */
async function enhancedRedirect(target, native) {
	const service = navigation(window);
	if (service) return service.visit(target.url, { replace: target.replace });
	native();
	return "native";
}

// resources/ts/state/paths.ts
/**
* Parse a dotted property path and reject malformed or prototype-related segments.
*
* @throws Error For an invalid or unsafe state path.
*/
function path(value) {
	if (!/^[a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_-]+)*$/.test(value)) throw new Error("Invalid state path.");
	const parts = value.split(".");
	if (parts.some((part) => forbidden.has(part))) throw new Error("Unsafe state path.");
	return parts;
}
/**
* Read an owned nested value without traversing inherited object properties.
*/
function read(value, name) {
	let current = value;
	for (const part of path(name)) {
		if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return void 0;
		current = Array.isArray(current) ? current[Number(part)] : current[part];
	}
	return current;
}
/**
* Apply a local draft at a validated nested path.
*
* Missing containers follow the next path segment. Named edits convert PHP-style
* empty arrays into records so JSON serialization retains those values.
*
* @throws Error If a path is unsafe or attempts to traverse scalar state.
*/
function write(value, name, replacement) {
	const parts = path(name);
	let current = value;
	for (const [index, part] of parts.entries()) {
		if (index === parts.length - 1) {
			assign(current, part, replacement);
			return;
		}
		let child = Reflect.get(current, part);
		if (child === void 0) {
			child = /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
			assign(current, part, child);
		}
		const next = parts[index + 1] ?? "";
		if (Array.isArray(child) && !isArrayIndex(next)) {
			const fields = {};
			child.forEach((entry, index) => {
				fields[String(index)] = entry;
			});
			child = fields;
			assign(current, part, child);
		}
		if (child === null || typeof child !== "object") throw new Error("Cannot traverse scalar state.");
		current = child;
	}
}
/**
* Recognize canonical JSON-list indices rather than array properties or leading-zero keys.
*/
function isArrayIndex(value) {
	const number = Number(value);
	return Number.isInteger(number) && number >= 0 && number < 0xffffffff && String(number) === value;
}
/**
* Use the proxy's set trap so Alpine observes edits, including newly created containers.
*/
function assign(target, key, value) {
	if (!Reflect.set(target, key, value)) throw new Error("Cannot update state.");
}
/** Check declaration paths without throwing while validating untrusted metadata. */
function validPath(value) {
	return /^[a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_-]+)*$/.test(value) && !value.split(".").some((part) => forbidden.has(part));
}
/** Apply independently owned paths without replacing sibling selections or drafts. */
function mergeChanges(value, changes) {
	const merged = clone(value);
	for (const [name, replacement] of Object.entries(changes)) write(merged, name, replacement);
	return merged;
}

// resources/ts/url/arrays.ts
const identifier = /^[a-zA-Z_][a-zA-Z0-9_-]*$/;
/** Keep query names and map keys literal, safe, and independent of PHP normalization. */
function queryName(name) {
	return name === name.trim() && identifier.test(name) && !forbidden.has(name);
}
/** Reserve the owning state-record level while validating string query structures. */
function stringTree(value, depth = 1) {
	if (depth > 32) return false;
	if (typeof value === "string") return true;
	if (Array.isArray(value)) return value.every((entry) => stringTree(entry, depth + 1));
	return record(value) && Object.keys(value).length > 0 && Object.entries(value).every(([key, entry]) => queryName(key) && stringTree(entry, depth + 1));
}
/** Merge partial maps; supplied lists and explicit empty arrays replace their defaults. */
function mergeMaps(value, defaults) {
	if (Array.isArray(value) || Array.isArray(defaults)) return value;
	const merged = structuredClone(defaults);
	for (const [key, entry] of Object.entries(value)) {
		const previous = Object.hasOwn(defaults, key) ? defaults[key] : void 0;
		merged[key] = typeof entry !== "string" && previous !== void 0 && typeof previous !== "string" ? mergeMaps(entry, previous) : entry;
	}
	return merged;
}

// resources/ts/url/query-value.ts
/** Insert raw segments without allocating sparse arrays or normalizing map keys. */
function insert(node, path, value, depth = 0) {
	if (depth > 32 || path.length > 0 && node.scalar !== void 0 || path.length === 0 && node.children.size > 0) throw new Error("Conflicting or excessive query structure.");
	const segment = path.shift();
	if (segment === void 0) {
		node.scalar = value;
		return;
	}
	const key = segment === "" ? String(node.children.size) : segment;
	if (!queryName(key) && !/^(0|[1-9][0-9]*)$/.test(key) && key !== "~null" && key !== "~empty") throw new Error("Invalid query path.");
	let child = node.children.get(key);
	if (!child) {
		child = { children: /* @__PURE__ */ new Map() };
		node.children.set(key, child);
	}
	insert(child, path, value, depth + 1);
}
/** Decode only dense lists, safe maps, and sole literal null/empty markers. */
function value(node) {
	if (node.scalar !== void 0) return node.scalar;
	const entries = [];
	let list;
	for (const [key, child] of node.children) {
		if (key === "~null" || key === "~empty") {
			if (node.children.size !== 1 || child.scalar !== "1" || child.children.size > 0) throw new Error("Invalid query marker.");
			return key === "~null" ? null : [];
		}
		const numeric = /^[0-9]+$/.test(key);
		list ??= numeric;
		if (list !== numeric || numeric && key !== String(entries.length)) throw new Error("Mixed or sparse query array.");
		entries.push([key, value(child)]);
	}
	return list === false ? Object.fromEntries(entries) : entries.map(([, entry]) => entry);
}
/** Parse one owned parameter tree independently of malformed unrelated input. */
function queryValue(params, name) {
	const node = { children: /* @__PURE__ */ new Map() };
	let present = false;
	let replace = false;
	try {
		for (const [key, entry] of params) {
			if (key !== name && !key.startsWith(`${name}[`)) continue;
			present = true;
			if (key === `${name}[~replace]`) {
				if (entry !== "1") return { valid: false };
				replace = true;
				continue;
			}
			const suffix = key.slice(name.length);
			if (!/^(?:\[[^[\]]*\])*$/.test(suffix)) return { valid: false };
			insert(node, [...suffix.matchAll(/\[([^[\]]*)\]/g)].map((match) => match[1] ?? ""), entry);
		}
		const decoded = present ? value(node) : null;
		if (replace && (decoded === null || typeof decoded !== "object")) return { valid: false };
		return {
			valid: true,
			present,
			replace,
			value: decoded
		};
	} catch {
		return { valid: false };
	}
}

// resources/ts/url/codec.ts
/** Check a value against the intentionally small, lossless query vocabulary. */
function urlValue(value, type, nullable = false) {
	if (value === null) return nullable && [
		"string",
		"int",
		"float",
		"bool"
	].includes(type);
	switch (type) {
		case "string": return typeof value === "string";
		case "bool": return typeof value === "boolean";
		case "int": return typeof value === "number" && Number.isSafeInteger(value);
		case "float": return typeof value === "number" && jsonNumber(value);
		case "array": return typeof value !== "string" && stringTree(value);
		default: return false;
	}
}
/** Reject malformed declaration metadata before claiming any page parameters. */
function urlFields(value) {
	if (!record(value)) return false;
	const names = /* @__PURE__ */ new Set();
	return Object.entries(value).every(([property, field]) => {
		if (!validPath(property) || !record(field) || typeof field.name !== "string" || !queryName(field.name) || names.has(field.name) || typeof field.type !== "string" || field.nullable !== void 0 && typeof field.nullable !== "boolean" || field.type === "array" && field.nullable === true || !urlValue(field.default, field.type, field.nullable === true) || typeof field.history !== "boolean") return false;
		names.add(field.name);
		return true;
	});
}
/** Require every declared query property to be present with its supported value type. */
function urlState(values, fields) {
	return Object.entries(fields).every(([property, field]) => urlValue(read(values, property), field.type, field.nullable === true));
}
/** Compare declarations without depending on JSON object key order. */
function sameFields(left, right) {
	return Object.keys(left).length === Object.keys(right).length && Object.entries(left).every(([property, field]) => {
		const other = right[property];
		return other !== void 0 && field.name === other.name && field.type === other.type && field.history === other.history && field.nullable === true === (other.nullable === true) && equal(field.default, other.default);
	});
}
/** Decode an owned field; malformed values independently restore its declared default. */
function readField(params, field) {
	const raw = queryValue(params, field.name);
	if (!raw.valid || !raw.present) return structuredClone(field.default);
	if (field.type === "array") {
		const tree = raw.value === "" ? [] : raw.value;
		return typeof tree !== "string" && stringTree(tree) && typeof field.default !== "string" && stringTree(field.default) ? mergeMaps(tree, raw.replace ? [] : field.default) : structuredClone(field.default);
	}
	if (raw.value === null && field.nullable === true) return null;
	if (typeof raw.value !== "string") return structuredClone(field.default);
	const scalar = raw.value;
	let value = scalar;
	if (field.type === "bool") value = scalar === "1" ? true : scalar === "0" ? false : null;
	else if (field.type === "int") value = scalar === scalar.trim() && /^-?(0|[1-9][0-9]*)$/.test(scalar) ? Number(scalar) : null;
	else if (field.type === "float") value = scalar === scalar.trim() && /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/.test(scalar) ? Number(scalar) : null;
	return urlValue(value, field.type) ? value : structuredClone(field.default);
}
/** Identify malformed UTF-8 before URLSearchParams replaces invalid octets with U+FFFD. */
function malformedKeys(search) {
	const invalid = /* @__PURE__ */ new Set();
	const query = search.startsWith("?") ? search.slice(1) : search;
	for (const pair of query.split("&")) try {
		decodeURIComponent(pair.replace(/%(?![a-f0-9]{2})/gi, "%25"));
	} catch {
		for (const key of new URLSearchParams(`&${pair}`).keys()) invalid.add(key);
	}
	return invalid;
}
function readQuery(search, fields) {
	if (new TextEncoder().encode(search).length > 1048576) return Object.fromEntries(Object.entries(fields).map(([property, field]) => [property, structuredClone(field.default)]));
	const params = new URLSearchParams(search);
	const invalid = malformedKeys(search);
	return Object.fromEntries(Object.entries(fields).map(([property, field]) => [property, [...invalid].some((key) => key === field.name || key.startsWith(`${field.name}[`)) ? structuredClone(field.default) : readField(params, field)]));
}
/** Replace owned keys only, keeping unrelated query parameters and list ordering intact. */
function writeQuery(url, fields, values) {
	for (const [property, field] of Object.entries(fields)) {
		const value = read(values, property);
		if (!urlValue(value, field.type, field.nullable === true)) throw new Error("Invalid accepted URL state.");
		for (const key of [...url.searchParams.keys()]) if (key === field.name || key.startsWith(`${field.name}[`)) url.searchParams.delete(key);
		if (equal(value, field.default)) continue;
		appendValue(url.searchParams, field.name, value);
	}
}
/** Preserve nulls and empty nested arrays without changing ordinary string values. */
function appendValue(params, name, value, depth = 0) {
	if (value === null) params.append(`${name}[~null]`, "1");
	else if (typeof value === "object") {
		const entries = Object.entries(value);
		if (depth === 0 && !Array.isArray(value)) params.append(`${name}[~replace]`, "1");
		if (entries.length === 0) params.append(depth === 0 ? name : `${name}[~empty]`, depth === 0 ? "" : "1");
		for (const [key, entry] of entries) appendValue(params, `${name}[${key}]`, entry, depth + 1);
	} else params.append(name, typeof value === "boolean" ? value ? "1" : "0" : String(value));
}

// resources/ts/url/coordinator.ts
/**
* Coordinates independent islands sharing one address bar and browser history.
*
* Navigation generations prevent older responses from undoing Back/Forward. History
* stores URLs only; application history state is preserved and signed snapshots stay out of it.
*/
var UrlCoordinator = class {
	host;
	empty;
	owners = /* @__PURE__ */ new Set();
	claims = /* @__PURE__ */ new Set();
	generation = 0;
	initializing = false;
	suspended = false;
	navigate = () => {
		if (!navigation(this.host)) this.restore();
	};
	/** Restore URL owners only after the page history controller has selected this document. */
	restore() {
		this.generation++;
		for (const owner of [...this.owners]) this.safely(owner, () => owner.restore({
			values: readQuery(this.host.location.search, owner.fields),
			epoch: this.generation
		}));
	}
	/** Invalidate old replies while a document visit is being prepared. */
	suspend() {
		this.suspended = true;
		this.generation++;
	}
	/** Reconcile retained owners against the committed destination before new islands initialize. */
	resume(restore) {
		this.suspended = false;
		if (restore) this.restore();
	}
	constructor(host, empty = () => {}) {
		this.host = host;
		this.empty = empty;
	}
	/** Register all claims atomically and canonicalize initial values without pushing history. */
	register(fields, accepted, restore, failure = (cause) => {
		throw cause;
	}, root) {
		for (const owner of this.owners) if (owner.root && !owner.root.isConnected) this.release(owner, false);
		for (const field of Object.values(fields)) if (this.claims.has(field.name)) throw new Error(`URL parameter "${field.name}" already belongs to another island. Use an alias or urlPrefix.`);
		if (!this.owners.size) this.host.addEventListener("popstate", this.navigate);
		const owner = {
			fields,
			accepted: accepted === void 0 ? void 0 : this.copy(fields, accepted),
			restore,
			failure,
			root
		};
		this.owners.add(owner);
		for (const field of Object.values(fields)) this.claims.add(field.name);
		if (!this.initializing) {
			this.initializing = true;
			const epoch = this.generation;
			queueMicrotask(() => {
				this.initializing = false;
				if (epoch === this.generation && this.owners.size && !this.suspended) try {
					this.initialize();
				} catch (cause) {
					for (const registered of this.owners) registered.failure(cause);
				}
			});
		}
		return {
			epoch: () => this.generation,
			accept: (state, epoch, restoring) => this.accept(owner, state, epoch, restoring),
			dispose: () => this.release(owner)
		};
	}
	/** Release claims immediately when a keyed root is replaced, before observer cleanup. */
	release(owner, finish = true) {
		if (!this.owners.delete(owner)) return;
		for (const field of Object.values(owner.fields)) this.claims.delete(field.name);
		if (!this.owners.size && finish) {
			this.host.removeEventListener("popstate", this.navigate);
			this.empty();
		}
	}
	/** Merge only this owner's accepted values into the current address bar. */
	accept(owner, state, epoch, restoring) {
		const previous = owner.accepted;
		owner.accepted = this.copy(owner.fields, state);
		if (this.suspended || epoch !== this.generation || !this.owners.has(owner)) return;
		const url = new URL(this.host.location.href);
		writeQuery(url, owner.fields, state);
		const push = !restoring && previous !== void 0 && Object.entries(owner.fields).some(([property, field]) => field.history && !equal(read(previous, property), read(state, property)));
		this.write(url, push);
	}
	/** Copy claimed properties only, keeping URL lists independent of mutable island drafts. */
	copy(fields, state) {
		const selected = {};
		for (const property of Object.keys(fields)) {
			const value = read(state, property);
			if (value !== void 0) write(selected, property, value);
		}
		return clone(selected);
	}
	/** Route native history and restoration failures through the owning island's feedback. */
	safely(owner, operation) {
		try {
			operation();
		} catch (cause) {
			owner.failure(cause);
		}
	}
	initialize() {
		const url = new URL(this.host.location.href);
		for (const owner of this.owners) if (owner.accepted !== void 0) writeQuery(url, owner.fields, owner.accepted);
		this.write(url, false);
	}
	write(url, push) {
		if (url.href === this.host.location.href) return;
		const service = navigation(this.host);
		if (service) {
			service.query(url, push);
			return;
		}
		this.host.history[push ? "pushState" : "replaceState"](this.host.history.state, "", url);
	}
};
const coordinators = /* @__PURE__ */ new WeakMap();
/** Acquire a page coordinator only when at least one island declares URL state. */
function pageUrl(host) {
	let coordinator = coordinators.get(host);
	if (!coordinator) {
		coordinator = new UrlCoordinator(host, () => {
			if (!navigation(host)) coordinators.delete(host);
		});
		coordinators.set(host, coordinator);
	}
	return coordinator;
}

// resources/ts/scheduling/targets.ts
/**
* Normalize request selectors shared by immediate and delayed activity queries.
*/
function target(selector, args) {
	const result = typeof selector === "object" && selector !== null ? { ...selector } : selector === void 0 ? {} : {
		action: selector,
		...args.length ? { args } : {}
	};
	if (result.action !== void 0 && result.action !== null && typeof result.action !== "string" || result.args !== void 0 && (typeof result.action !== "string" || !Array.isArray(result.args) || !json(result.args)) || result.delay !== void 0 && (!Number.isInteger(result.delay) || result.delay < 0 || result.delay > 6e4)) throw new Error("Invalid request activity target.");
	if (args.length && (selector === void 0 || selector === null || typeof selector === "object")) throw new Error("Arguments require an action target.");
	return {
		...result.action === void 0 ? {} : { action: result.action },
		...result.args === void 0 ? {} : { args: copyArguments(result.args) },
		...result.delay === void 0 ? {} : { delay: result.delay }
	};
}
/**
* Compare JSON tuples independently of record key order, retaining scalar types.
*/
function canonical(value) {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (record(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key] ?? null)}`).join(",")}}`;
	return JSON.stringify(value);
}
/**
* Match a complete argument tuple, or all invocations of an unqualified action.
*/
function matches(query, invocation) {
	return (invocation.upload === void 0 || query.action === void 0 && query.args === void 0) && (query.action === void 0 || query.action === invocation.action) && (query.args === void 0 || canonical(query.args) === canonical(invocation.args));
}
/**
* Validate and detach action arguments before accepting work into the queue.
*/
function copyArguments(args) {
	if (!json(args)) throw new Error("Invalid action arguments.");
	const copy = JSON.parse(JSON.stringify(args));
	if (!Array.isArray(copy) || !json(copy)) throw new Error("Invalid action arguments.");
	return copy;
}

// resources/ts/scheduling/request-activity.ts
/**
* Exposes reactive queue activity and delayed feedback for one island.
*
* Equivalent queries share a timer while matching work remains pending. Activity
* is browser-local and never becomes transported state or an execution guarantee.
*/
var RequestActivity = class {
	reactive;
	loadingDelay;
	state;
	accepted = /* @__PURE__ */ new Map();
	delayed = /* @__PURE__ */ new Map();
	/**
	* Use the host Alpine instance's reactivity for queue and timer transitions.
	*/
	constructor(reactive, loadingDelay = 200) {
		this.reactive = reactive;
		this.loadingDelay = loadingDelay;
		this.state = reactive({ requests: [] });
	}
	/**
	* Publish accepted queue work and end delayed intervals whose targets settled.
	*/
	update(requests) {
		for (const request of this.accepted.keys()) if (!requests.includes(request)) this.accepted.delete(request);
		for (const request of requests) if (!this.accepted.has(request)) this.accepted.set(request, Date.now());
		this.state.requests = requests;
		for (const [key, entry] of this.delayed) {
			if (this.state.requests.some((request) => matches(entry.query, request))) continue;
			clearTimeout(entry.timer);
			entry.visible.value = false;
			this.delayed.delete(key);
		}
	}
	/**
	* Report matching queued or executing work immediately.
	*/
	pending(selector, ...args) {
		const query = target(selector, args);
		return this.state.requests.some((request) => matches(query, request));
	}
	/**
	* Report a continuously pending target after its configurable visual delay.
	*/
	loading(selector, ...args) {
		const query = target(selector, args);
		if (!this.pending(query)) return false;
		const delay = query.delay ?? this.loadingDelay;
		if (delay === 0) return true;
		const key = canonical({
			...query,
			delay
		});
		let entry = this.delayed.get(key);
		if (!entry) {
			const started = Math.min(...[...this.accepted].filter(([request]) => matches(query, request)).map(([, time]) => time));
			const remaining = Math.max(0, started + delay - Date.now());
			const visible = this.reactive({ value: remaining === 0 });
			entry = {
				query,
				visible,
				timer: remaining === 0 ? void 0 : setTimeout(() => {
					visible.value = true;
				}, remaining)
			};
			this.delayed.set(key, entry);
		}
		return entry.visible.value;
	}
	/**
	* Cancel all visual timers and release pending state when the island disappears.
	*/
	dispose() {
		this.update([]);
	}
};

// resources/ts/navigation/activity.ts
/**
* Reuses island feedback timing for page visits without transporting presentation settings.
* Applications own indicator markup; equivalent Alpine loading queries share timers.
*/
var NavigationActivity = class {
	store;
	requests;
	constructor(reactive, loadingDelay = 200) {
		this.requests = new RequestActivity(reactive, loadingDelay);
		const requests = this.requests;
		this.store = {
			get pending() {
				return requests.pending();
			},
			loading: (options) => requests.loading(options)
		};
	}
	start() {
		this.requests.update([{
			action: null,
			args: []
		}]);
	}
	finish() {
		this.requests.dispose();
	}
};

// resources/ts/navigation/head.ts
function stylesheet(node) {
	return node instanceof HTMLLinkElement && node.relList.contains("stylesheet");
}
/** Validate literal head policies before loading assets or changing the active head. */
function assetPolicy(node, attribute) {
	const declarations = node.getAttributeNames().filter((name) => name === attribute || name.startsWith(attribute + "."));
	if (!declarations.length) return;
	const value = node.getAttribute(attribute);
	if (node.parentElement?.localName !== "head" || declarations.length !== 1 || declarations[0] !== attribute || value !== "reload" && value !== "persist" || value === "reload" && !stylesheet(node) && !(node instanceof HTMLScriptElement && node.hasAttribute("src")) || value === "persist" && (!stylesheet(node) && !(node instanceof HTMLStyleElement) || !node.id.trim())) throw new Error("x-interact:asset requires reload on an external head asset, or persist on a head style with a unique nonempty id, without modifiers.");
	return value;
}
/** Canonicalize attribute order and resource URLs once per head element. */
function headEntries(nodes, base, attribute) {
	const entries = [];
	const ids = /* @__PURE__ */ new Map();
	for (const node of nodes) {
		if (node.id) ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
		const attributes = [...node.attributes].map(({ name, value }) => {
			if (name === "nonce" && "nonce" in node && typeof node.nonce === "string") value = node.nonce;
			if (name === "src" || name === "href") value = new URL(value, base).href;
			return [name, value];
		}).sort(([a = ""], [b = ""]) => a.localeCompare(b));
		entries.push({
			node,
			policy: assetPolicy(node, attribute),
			signature: JSON.stringify([
				node.localName,
				attributes,
				node.textContent
			])
		});
	}
	if (entries.some(({ node, policy }) => policy === "persist" && ids.get(node.id) !== 1)) throw new Error("Persistent head styles require unique ids.");
	return entries;
}
/** Compare ordered tracked assets, including additions, removals, and hashed URL changes. */
function trackedAssets(entries) {
	return JSON.stringify(entries.filter((entry) => entry.policy === "reload").map((entry) => entry.signature));
}

// resources/ts/navigation/assets.ts
function executable(script) {
	const type = script.type.trim().toLowerCase();
	return !type || [
		"module",
		"importmap",
		"speculationrules"
	].includes(type) || /^(?:text|application)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?$/.test(type) || ["text/jscript", "text/livescript"].includes(type);
}
function key(script, base) {
	return JSON.stringify([
		new URL(script.getAttribute("src") ?? "", base).href,
		script.type,
		script.integrity,
		script.crossOrigin,
		script.noModule
	]);
}
/** Preserve a relative resource's resolved URL when history changes the document base. */
function stableUrls(node, source, base) {
	for (const name of ["src", "href"]) {
		const value = source.getAttribute(name);
		if (value !== null && !/^(?:[a-z][\w+.-]*:|\/)/i.test(value)) node.setAttribute(name, new URL(value, base).href);
	}
}
/**
* Reconciles server-declared head elements under the original document's security policy.
* Styles stage before commit; scripts execute once before incoming Alpine initialization.
*/
var PageAssets = class {
	document;
	attribute;
	scripts = /* @__PURE__ */ new Map();
	managed;
	constructor(document, attribute = "x-interact:asset") {
		this.document = document;
		this.attribute = attribute;
		this.managed = new Set(document.head.children);
		for (const script of document.querySelectorAll("script[src]")) this.scripts.set(key(script, document.baseURI), script);
	}
	async prepare(next, url, signal) {
		const base = this.document.baseURI;
		const before = headEntries([...this.managed].filter((node) => node.parentNode === this.document.head), base, this.attribute);
		const after = headEntries(next.head.children, url, this.attribute);
		if (trackedAssets(before) !== trackedAssets(after)) throw new Error("Tracked head assets require native navigation.");
		const scripts = [...next.querySelectorAll("script")].filter(executable);
		if (scripts.some((script) => !script.hasAttribute("src") && script.textContent?.trim())) throw new Error("Executable inline scripts require native navigation.");
		const matches = /* @__PURE__ */ new Map();
		for (const { node, signature } of before) {
			const bucket = matches.get(signature);
			if (bucket) bucket.nodes.push(node);
			else matches.set(signature, {
				nodes: [node],
				index: 0
			});
		}
		const desired = [];
		const staged = [];
		const loading = new AbortController();
		const discard = () => {
			loading.abort();
			for (const { link } of staged) link.remove();
		};
		signal.addEventListener("abort", discard, { once: true });
		try {
			signal.throwIfAborted();
			for (const { node, signature } of after) {
				const bucket = matches.get(signature);
				const existing = bucket?.nodes[bucket.index];
				if (existing && bucket) {
					bucket.index++;
					desired.push(existing);
					continue;
				}
				const clone = node.cloneNode(true);
				if (!(clone instanceof Element)) throw new Error("Invalid head element.");
				if (stylesheet(clone)) {
					clone.href = new URL(clone.getAttribute("href") ?? "", url).href;
					if (!destination(clone.href)) throw new Error("Invalid stylesheet.");
					const media = clone.getAttribute("media");
					clone.media = "not all";
					staged.push({
						link: clone,
						media
					});
				}
				desired.push(clone);
			}
			await Promise.all(staged.map(({ link }) => link.hasAttribute("disabled") || link.relList.contains("alternate") ? Promise.resolve() : this.load(link, loading.signal)));
			for (const script of scripts) {
				if (!script.hasAttribute("src") || script.noModule) continue;
				const identity = key(script, url);
				if (this.scripts.has(identity)) continue;
				const clone = this.document.createElement("script");
				for (const attribute of script.attributes) clone.setAttribute(attribute.name, attribute.value);
				clone.nonce = script.nonce;
				clone.src = new URL(script.getAttribute("src") ?? "", url).href;
				if (!destination(clone.src)) throw new Error("Invalid script destination.");
				clone.async = false;
				await this.load(clone, loading.signal);
				this.scripts.set(identity, clone);
			}
			const used = new Set(desired);
			for (const [index, node] of desired.entries()) if (node instanceof HTMLScriptElement && node.hasAttribute("src") && executable(node)) {
				const loaded = this.scripts.get(key(node, url));
				if (loaded && !used.has(loaded)) {
					desired[index] = loaded;
					used.add(loaded);
				}
			}
			signal.throwIfAborted();
			return () => {
				signal.throwIfAborted();
				signal.removeEventListener("abort", discard);
				const ids = new Set(after.map(({ node }) => node.id).filter(Boolean));
				const retained = before.filter(({ node, policy }) => policy === "persist" && !ids.has(node.id)).map(({ node }) => node);
				const ordered = [...retained, ...desired];
				for (const node of retained) stableUrls(node, node, base);
				for (const [index, node] of desired.entries()) {
					const source = after[index]?.node;
					if (source) stableUrls(node, source, url);
				}
				const keep = new Set(ordered);
				for (const node of this.managed) if (!keep.has(node)) node.remove();
				let cursor = this.document.head.firstElementChild;
				for (const node of ordered) if (node === cursor) cursor = cursor.nextElementSibling;
				else this.document.head.insertBefore(node, cursor);
				for (const { link, media } of staged) if (media === null) link.removeAttribute("media");
				else link.media = media;
				this.managed = keep;
			};
		} catch (cause) {
			signal.removeEventListener("abort", discard);
			discard();
			throw cause;
		}
	}
	load(node, signal) {
		return new Promise((resolve, reject) => {
			const finish = (cause) => {
				clearTimeout(timeout);
				signal.removeEventListener("abort", abort);
				node.removeEventListener("load", loaded);
				node.removeEventListener("error", failed);
				if (cause) {
					node.remove();
					reject(cause);
				} else resolve();
			};
			const abort = () => finish(new DOMException("Navigation canceled.", "AbortError"));
			const loaded = () => finish();
			const failed = () => finish(/* @__PURE__ */ new Error("A navigation asset failed to load."));
			const timeout = setTimeout(failed, 15e3);
			node.addEventListener("load", loaded, { once: true });
			node.addEventListener("error", failed, { once: true });
			signal.addEventListener("abort", abort, { once: true });
			if (signal.aborted) abort();
			else this.document.head.append(node);
		});
	}
};

// resources/ts/navigation/nonces.ts
/** Read only CSP nonce source expressions governing script/style elements. */
function responseNonces(headers) {
	const result = /* @__PURE__ */ new Set();
	for (const name of ["Content-Security-Policy", "Content-Security-Policy-Report-Only"]) {
		const policy = headers.get(name) ?? "";
		for (const directive of policy.matchAll(/(?:^|[;,])\s*(?:default-src|script-src(?:-elem)?|style-src(?:-elem)?)\s+([^;,]*)/gi)) for (const source of (directive[1] ?? "").matchAll(/'nonce-([A-Za-z0-9+/_-]+={0,2})'/gi)) if (source[1]) result.add(source[1]);
	}
	return [...result];
}
/** Read native nonce-hiding attributes without publishing their values in metadata content. */
function documentNonces(document) {
	const count = documentIdentity(document)?.nonceCount ?? 0;
	const markers = document.head.querySelectorAll("meta[name=\"interact-navigation-nonce\"]");
	if (markers.length !== count) throw new Error("Invalid navigation nonce markers.");
	const nonces = /* @__PURE__ */ new Set();
	markers.forEach((marker, index) => {
		const nonce = marker.nonce;
		if (marker.content !== String(index) || !nonce || nonces.has(nonce)) throw new Error("Invalid navigation nonce marker.");
		nonces.add(nonce);
	});
	return [...nonces];
}
/**
* Rewrite nonce-bearing styles inertly before the document parser evaluates their CSP.
*
* Chromium checks style CSP even in DOMParser documents. A temporary, unpredictable
* attribute links rewritten style tags to their original values for later validation;
* skipped or ambiguously parsed markup cannot acquire an active nonce capability.
* Comments and raw-text contents stay byte-for-byte intact. No extra pass is needed
* for the common case without rotating nonces.
*/
function parseDocument(html, current, advertised) {
	const active = documentNonces(current);
	const originals = /* @__PURE__ */ new Map();
	if (!active.length || !advertised.length) return {
		document: new DOMParser().parseFromString(html, "text/html"),
		originals
	};
	const mapping = new Map(advertised.map((nonce, index) => [nonce, active[index]]));
	const marker = "data-interact-nonce-" + [...crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16))].map((value) => value.toString(16).padStart(2, "0")).join("");
	const values = [];
	const template = current.createElement("template");
	const tags = /<!--(?:>|->|[\s\S]*?(?:-->|--!>|$))|<![^>]*>|<\?[^>]*>|<\/?([a-z][^\s/>]*)(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
	let raw;
	const prepared = html.replace(tags, (tag, name) => {
		const tagName = name?.toLowerCase();
		if (raw) {
			if (tag.startsWith("</") && tagName === raw) raw = void 0;
			return tag;
		}
		if (!tagName || tag.startsWith("</")) return tag;
		if ([
			"script",
			"style",
			"textarea",
			"title",
			"xmp",
			"iframe",
			"noembed",
			"noframes",
			"plaintext"
		].includes(tagName)) raw = tagName;
		if (tagName !== "style" || !/\snonce\s*=/i.test(tag)) return tag;
		template.innerHTML = tag;
		const node = template.content.firstElementChild;
		if (!node || !("nonce" in node) || typeof node.nonce !== "string") return tag;
		const nonce = node.nonce;
		const replacement = mapping.get(nonce);
		if (replacement === void 0) {
			if (!active.includes(nonce)) return tag;
			node.removeAttribute("nonce");
		} else {
			node.setAttribute("nonce", replacement);
			node.setAttribute(marker, String(values.length));
			values.push(nonce);
		}
		return node.outerHTML.match(/^<[a-z][^\s/>]*(?:[^>"']|"[^"]*"|'[^']*')*>/i)?.[0] ?? tag;
	});
	const document = new DOMParser().parseFromString(prepared, "text/html");
	for (const node of document.querySelectorAll("[" + marker + "]")) {
		const original = values[Number(node.getAttribute(marker))];
		node.removeAttribute(marker);
		if (original !== void 0) originals.set(node, original);
	}
	return {
		document,
		originals
	};
}
/**
* Map only response-authorized nonces onto the active document's existing capabilities.
*
* Matching opaque policy fingerprints establishes structural compatibility. Header
* values verify the incoming markers; unrelated and pre-stamped active nonces are
* never promoted to an executable capability.
*/
function mapNonces(next, current, advertised, originals = /* @__PURE__ */ new Map()) {
	const before = documentNonces(current);
	const after = documentNonces(next);
	if (before.length !== after.length || after.length !== advertised.length || after.some((nonce, index) => nonce !== advertised[index])) throw new Error("The destination requires a fresh browser nonce policy.");
	if (!after.length) return;
	const mapping = /* @__PURE__ */ new Map();
	after.forEach((nonce, index) => {
		const active = before[index];
		if (active !== void 0) mapping.set(nonce, active);
	});
	const active = new Set(before);
	for (const element of next.querySelectorAll("[nonce]")) {
		const nonce = originals.get(element) ?? ("nonce" in element && typeof element.nonce === "string" ? element.nonce : element.getAttribute("nonce"));
		const replacement = mapping.get(nonce ?? "");
		if (replacement !== void 0) element.setAttribute("nonce", replacement);
		else if (nonce && active.has(nonce)) element.removeAttribute("nonce");
	}
}

// resources/ts/navigation/document.ts
/** Read runtime-owned compatibility data without treating it as an authorization capability. */
function documentIdentity(document) {
	const markers = document.head.querySelectorAll("meta[name=\"interact-navigation\"]");
	if (markers.length !== 1) return;
	try {
		const value = JSON.parse(markers[0]?.getAttribute("content") ?? "null");
		if (!record(value) || typeof value.version !== "string" || typeof value.application !== "string" || typeof value.session !== "string" || typeof value.policy !== "string" || value.nonceCount !== void 0 && (typeof value.nonceCount !== "number" || !Number.isSafeInteger(value.nonceCount) || value.nonceCount < 0)) return;
		return {
			version: value.version,
			application: value.application,
			session: value.session,
			policy: value.policy,
			...typeof value.nonceCount === "number" ? { nonceCount: value.nonceCount } : {}
		};
	} catch {
		return;
	}
}
/** Parse full HTML without running scripts; incompatible document policies require a native visit. */
function incomingDocument(html, current, nonces = []) {
	if (!/<!doctype\s+html[\s>]/i.test(html) || !/<html[\s>]/i.test(html) || !/<body[\s>]/i.test(html)) throw new Error("Navigation requires a complete HTML document.");
	const { document: next, originals } = parseDocument(html, current, nonces);
	const before = documentIdentity(current);
	const after = documentIdentity(next);
	if (!before || !after || before.version !== after.version || before.application !== after.application || before.session !== after.session || before.policy !== after.policy || next.querySelector("base, meta[http-equiv]")) throw new Error("The destination requires a fresh browser document.");
	mapNonces(next, current, nonces, originals);
	return next;
}
/** Replace document attributes while preserving page feedback until navigation settles. */
function copyAttributes(from, to) {
	for (const name of to.getAttributeNames()) to.removeAttribute(name);
	for (const attribute of from.attributes) to.setAttribute(attribute.name, attribute.value);
}

// resources/ts/navigation/history.ts
/** Unsupported application history shapes keep native navigation rather than being overwritten. */
function supportsPageHistory(value) {
	return value === null || record(value);
}
/** Read only Interact's namespace; application-owned history keys remain untouched. */
function pageEntry(value) {
	if (!record(value) || !record(value.interactNavigation)) return;
	const entry = value.interactNavigation;
	if (typeof entry.page !== "string" || !entry.page || !Number.isInteger(entry.index) || typeof entry.index !== "number" || typeof entry.x !== "number" || !Number.isFinite(entry.x) || typeof entry.y !== "number" || !Number.isFinite(entry.y)) return;
	return {
		page: entry.page,
		index: entry.index,
		x: entry.x,
		y: entry.y
	};
}
/**
* Coordinates visit and query entries without caching rendered HTML or signed island state.
* Entry indices also allow canceling a history visit without adding a replacement entry.
*/
var NavigationHistory = class {
	host;
	visit;
	current;
	previousScroll;
	restoring;
	scrollTimer;
	currentUrl;
	hash = () => {
		if (this.host.location.href === this.currentUrl) return;
		const active = pageEntry(this.host.history.state);
		if (active && (active.page !== this.current.page || active.index !== this.current.index)) return;
		this.current = {
			...this.current,
			index: this.current.index + 1,
			x: this.host.scrollX,
			y: this.host.scrollY
		};
		this.write(this.current, this.host.location.href, false);
		this.visit(this.current);
	};
	scroll = () => {
		if (this.scrollTimer !== void 0) return;
		this.scrollTimer = this.host.setTimeout(() => {
			this.scrollTimer = void 0;
			const active = pageEntry(this.host.history.state);
			if (active?.index === this.current.index && active.page === this.current.page && this.host.location.href === this.currentUrl) this.save();
		}, 500);
	};
	pop = (event) => {
		this.clearScroll();
		const entry = pageEntry(event.state);
		const before = new URL(this.currentUrl);
		const after = this.host.location;
		if ((!entry || entry.page === this.current.page && entry.index === this.current.index) && before.pathname === after.pathname && before.search === after.search && before.hash !== after.hash) {
			this.hash();
			return;
		}
		if (this.restoring !== void 0 && entry?.index === this.restoring) {
			this.restoring = void 0;
			this.currentUrl = this.host.location.href;
			return;
		}
		this.visit(entry);
	};
	constructor(host, visit) {
		this.host = host;
		this.visit = visit;
		this.previousScroll = host.history.scrollRestoration;
		this.currentUrl = host.location.href;
		this.current = pageEntry(host.history.state) ?? {
			page: [...crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16))].map((value) => value.toString(16).padStart(2, "0")).join(""),
			index: 0,
			x: host.scrollX,
			y: host.scrollY
		};
		this.write(this.current, host.location.href, false);
		host.history.scrollRestoration = "manual";
		host.addEventListener("popstate", this.pop);
		host.addEventListener("scroll", this.scroll, { passive: true });
		host.addEventListener("hashchange", this.hash);
	}
	save() {
		this.current = {
			...this.current,
			x: this.host.scrollX,
			y: this.host.scrollY
		};
		this.write(this.current, this.host.location.href, false);
	}
	query(url, push) {
		this.save();
		this.current = {
			...this.current,
			index: this.current.index + (push ? 1 : 0)
		};
		this.write(this.current, url.href, push);
	}
	commit(url, replace, restored) {
		this.current = restored ?? {
			page: [...crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16))].map((value) => value.toString(16).padStart(2, "0")).join(""),
			index: this.current.index + (replace ? 0 : 1),
			x: 0,
			y: 0
		};
		this.write(this.current, url.href, !restored && !replace);
	}
	sameDocument() {
		return new URL(this.currentUrl).pathname === this.host.location.pathname;
	}
	acceptQuery(entry) {
		this.clearScroll();
		this.current = entry;
		this.currentUrl = this.host.location.href;
	}
	cancel(entry) {
		this.restoring = this.current.index;
		this.host.history.go(this.current.index - entry.index);
	}
	dispose() {
		this.clearScroll();
		this.host.removeEventListener("popstate", this.pop);
		this.host.removeEventListener("scroll", this.scroll);
		this.host.removeEventListener("hashchange", this.hash);
		this.host.history.scrollRestoration = this.previousScroll;
	}
	write(entry, url, push) {
		this.clearScroll();
		const state = this.host.history.state;
		this.currentUrl = url;
		this.host.history[push ? "pushState" : "replaceState"]({
			...record(state) ? state : {},
			interactNavigation: entry
		}, "", url);
	}
	/** Cancel a deferred scroll save before another history entry takes ownership. */
	clearScroll() {
		this.host.clearTimeout(this.scrollTimer);
		this.scrollTimer = void 0;
	}
};

// resources/ts/navigation/prefetch.ts
/**
* Holds bounded responses and the GET owned by an active hover, focus, or mouse press.
* Completed responses belong only to that attempt; later reuse requires HTTP freshness.
* Detached HTML never initializes Alpine or owns polling, upload, or lazy-load activity.
*/
var PageFetcher = class {
	fetcher;
	entries = /* @__PURE__ */ new Map();
	constructor(fetcher = (url, options) => fetch(url, options)) {
		this.fetcher = fetcher;
	}
	prefetch(url, attempt) {
		if (attempt?.aborted) return;
		const previous = this.entries.get(url);
		if (previous && (!previous.value || previous.value.cacheUntil > Date.now() || previous.attempt && !previous.attempt.aborted && (!attempt || previous.attempt === attempt))) {
			if (attempt) this.hold(url, previous, attempt);
			return;
		}
		this.entries.delete(url);
		while (this.entries.size >= 8) {
			const oldest = this.entries.keys().next().value;
			if (oldest) {
				this.entries.get(oldest)?.controller.abort();
				this.entries.delete(oldest);
			}
		}
		const controller = new AbortController();
		const entry = {
			controller,
			promise: this.fetch(url, controller.signal)
		};
		this.entries.set(url, entry);
		if (attempt) this.hold(url, entry, attempt);
		entry.promise.then((value) => {
			if (this.entries.get(url) !== entry) return;
			entry.value = value;
			if (value.cacheUntil <= Date.now() && !entry.attempt) this.entries.delete(url);
		}, () => {
			if (this.entries.get(url) === entry) this.entries.delete(url);
		});
	}
	async take(url, signal, attempt) {
		const entry = this.entries.get(url);
		const owned = attempt !== void 0 && !attempt.aborted && entry?.attempt === attempt;
		if (!entry || entry.value && entry.value.cacheUntil <= Date.now() && !owned) return this.fetch(url, signal);
		this.entries.delete(url);
		const abort = () => entry.controller.abort();
		signal.addEventListener("abort", abort, { once: true });
		try {
			signal.throwIfAborted();
			return await entry.promise;
		} finally {
			signal.removeEventListener("abort", abort);
		}
	}
	clear() {
		for (const entry of this.entries.values()) entry.controller.abort();
		this.entries.clear();
	}
	/** Keep early responses for their originating attempt and release abandoned work. */
	hold(url, entry, attempt) {
		if (entry.attempt === attempt) return;
		entry.attempt = attempt;
		attempt.addEventListener("abort", () => {
			if (this.entries.get(url) !== entry || entry.attempt !== attempt) return;
			delete entry.attempt;
			if (!entry.value || entry.value.cacheUntil <= Date.now()) {
				this.entries.delete(url);
				entry.controller.abort();
			}
		}, { once: true });
	}
	async fetch(url, signal) {
		const response = await this.fetcher(url, {
			method: "GET",
			cache: "no-store",
			credentials: "same-origin",
			headers: { Accept: "text/html" },
			signal
		});
		if (!response.ok || response.status !== 200 || !response.headers.get("Content-Type")?.toLowerCase().includes("text/html") || response.headers.has("Content-Disposition")) throw new Error("Navigation requires a successful HTML document.");
		const final = new URL(response.url || url, url);
		if (final.origin !== new URL(url).origin) throw new Error("Navigation left the current origin.");
		if (!final.hash) final.hash = new URL(url).hash;
		const cache = response.headers.get("Cache-Control") ?? "";
		const freshness = /(?:^|,)\s*max-age=(\d+)/i.exec(cache)?.[1];
		const age = Number(response.headers.get("Age") ?? 0);
		const ttl = freshness && !/\b(?:no-store|no-cache)\b/i.test(cache) ? Math.min(30, Math.max(0, Number(freshness) - age)) : 0;
		return {
			html: await response.text(),
			url: final.href,
			cacheUntil: Date.now() + ttl * 1e3,
			nonces: responseNonces(response.headers)
		};
	}
};

// resources/ts/dom/selection.ts
/**
* Capture a focused text control's selection before morphing and draft reconciliation.
*
* The returned callback restores only a surviving control. Removed controls and
* input types without text selection do not receive focus or caret updates.
*/
function preserveSelection(root) {
	const active = document.activeElement;
	if (!root.contains(active) || !(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return () => {};
	const start = active.selectionStart;
	const end = active.selectionEnd;
	const direction = active.selectionDirection;
	return () => {
		if (!active.isConnected || start === null || end === null) return;
		active.focus({ preventScroll: true });
		active.setSelectionRange(start, end, direction ?? void 0);
	};
}

// resources/ts/navigation/persist.ts
/** Validate literal ownership before changing either document. */
function regions(document, attribute) {
	const result = /* @__PURE__ */ new Map();
	for (const node of [...document.getElementsByTagName("*")].filter((node) => node instanceof HTMLElement && node.hasAttribute(attribute))) {
		const key = node.getAttribute(attribute)?.trim();
		if (!key || node === document.body || !document.body.contains(node) || result.has(key) || node.closest("[data-interact-id]") || [...result.values()].some((parent) => parent.contains(node))) throw new Error("Persistent regions require unique keys outside islands and cannot nest.");
		result.set(key, node);
	}
	return result;
}
/** Match fresh authorized layout mounts without comparing their mutable drafts or signed routes. */
function retainedRegions(current, incoming, attribute) {
	const old = regions(current, attribute);
	const next = regions(incoming, attribute);
	const result = [];
	for (const [key, node] of next) {
		const existing = old.get(key);
		if (!existing || existing.tagName !== node.tagName) continue;
		const before = [...existing.querySelectorAll("[data-interact-id]")];
		const after = [...node.querySelectorAll("[data-interact-id]")];
		if (before.length !== after.length || before.some((root, index) => !root.dataset.interactMount || root.dataset.interactMount !== after[index]?.dataset.interactMount || root.dataset.interactEndpoint !== after[index]?.dataset.interactEndpoint)) continue;
		result.push({
			current: existing,
			incoming: node
		});
	}
	return result;
}
/** Capture both scroll axes and focused controls before persistent nodes are moved. */
function preserveRegions(retained) {
	const selection = preserveSelection(document.body);
	const active = document.activeElement;
	const focus = active instanceof HTMLElement && retained.some(({ current }) => current.contains(active)) ? active : void 0;
	const positions = retained.flatMap(({ current }) => [current, ...current.querySelectorAll("*")].filter((node) => node.scrollTop || node.scrollLeft).map((node) => ({
		node,
		x: node.scrollLeft,
		y: node.scrollTop
	})));
	return () => {
		focus?.focus({ preventScroll: true });
		if (focus) selection();
		for (const { node, x, y } of positions) {
			node.scrollLeft = x;
			node.scrollTop = y;
		}
	};
}

// resources/ts/navigation/controller.ts
/** Native fallback repeats only a page GET and never replays an island action. */
function nativeVisit(url, replace) {
	const before = new URL(window.location.href);
	const next = new URL(url, before);
	window.location[replace ? "replace" : "assign"](next.href);
	if (before.origin === next.origin && before.pathname === next.pathname && before.search === next.search && (before.hash || next.hash)) window.location.reload();
}
/**
* Owns document visits while island queues continue owning their own server operations.
*
* Only the latest visit may commit. Persistent nodes are moved outside Alpine cleanup,
* and browser history distinguishes fresh page visits from island query restoration.
*/
var NavigationController = class {
	Alpine;
	refresh;
	native;
	activity;
	assets;
	pages;
	history;
	unregister;
	generation = 0;
	pending;
	targetEntry;
	disposed = false;
	layoutOwner;
	layoutListeners = /* @__PURE__ */ new Set();
	hide = (event) => {
		if (!event.persisted) this.dispose();
	};
	constructor(Alpine, refresh, native = nativeVisit, fetcher, defaults = defaultTiming) {
		this.Alpine = Alpine;
		this.refresh = refresh;
		this.native = native;
		this.assets = new PageAssets(document, Alpine.prefixed("interact:asset"));
		this.pages = new PageFetcher(fetcher);
		this.activity = new NavigationActivity(Alpine.reactive, defaults.loadingDelay);
		Alpine.store("interactNavigation", this.activity.store);
		if (documentIdentity(document) && supportsPageHistory(window.history.state)) this.history = new NavigationHistory(window, (entry) => this.restore(entry));
		this.unregister = this.history ? registerNavigation(window, this) : () => {};
		window.addEventListener("pagehide", this.hide);
		queueMicrotask(() => {
			if (!this.disposed) this.emit("interact:navigated", {
				url: new URL(window.location.href),
				history: false
			});
		});
	}
	assetAttribute() {
		return this.Alpine.prefixed("interact:asset");
	}
	epoch() {
		return this.generation;
	}
	/** Observe only settled page layouts, including when subscribing during a visit. */
	observeLayout(listener) {
		if (!this.disposed) this.layoutListeners.add(listener);
		listener(!this.disposed && this.layoutOwner === void 0);
		return () => this.layoutListeners.delete(listener);
	}
	invalidate() {
		this.pages.clear();
	}
	prefetch(url, attempt) {
		if (!this.disposed && documentIdentity(document) && destination(url, true)) this.pages.prefetch(url, attempt);
	}
	query(url, push) {
		if (this.history) this.history.query(url, push);
		else window.history[push ? "pushState" : "replaceState"](window.history.state, "", url);
		document.dispatchEvent(new Event("interact:url"));
	}
	async visit(url, options = {}, attempt) {
		if (this.disposed) return "cancelled";
		if (!destination(url, true) || !this.history) {
			this.native(url, options.replace ?? false);
			return "native";
		}
		const next = new URL(url, window.location.href);
		const detail = {
			url: next,
			history: options.history ?? false
		};
		if (!this.emit("interact:navigate", detail, true)) return "cancelled";
		const entry = options.history ? this.targetEntry : void 0;
		if (!options.history) this.history.save();
		this.pending?.abort();
		const request = new AbortController();
		this.pending = request;
		const generation = ++this.generation;
		const query = pageUrl(window);
		query.suspend();
		this.activity.start();
		document.documentElement.setAttribute("aria-busy", "true");
		const scroll = {
			x: window.scrollX,
			y: window.scrollY
		};
		const releaseLayout = this.holdLayout();
		try {
			const response = await this.pages.take(next.href, request.signal, attempt);
			this.current(request, generation);
			const incoming = incomingDocument(response.html, document, response.nonces);
			const commitHead = await this.assets.prepare(incoming, response.url, request.signal);
			this.current(request, generation);
			const retained = retainedRegions(document, incoming, this.Alpine.prefixed("interact:persist"));
			const final = new URL(response.url, next);
			this.emit("interact:navigating", {
				...detail,
				url: final
			});
			this.current(request, generation);
			const restore = preserveRegions(retained);
			const focused = document.activeElement;
			const keptFocus = focused instanceof HTMLElement && retained.some(({ current }) => current.contains(focused));
			this.Alpine.mutateDom(() => {
				for (const { current, incoming: replacement } of retained) {
					const before = [...current.querySelectorAll("[data-interact-id]")];
					const after = [...replacement.querySelectorAll("[data-interact-id]")];
					before.forEach((root, index) => {
						const fresh = after[index];
						if (fresh) this.refresh(root, fresh);
					});
					current.remove();
					replacement.replaceWith(current);
				}
				this.Alpine.destroyTree(document.body);
				this.history?.commit(final, options.replace ?? false, entry);
				commitHead();
				copyAttributes(incoming.documentElement, document.documentElement);
				document.documentElement.setAttribute("aria-busy", "true");
				copyAttributes(incoming.body, document.body);
				document.body.replaceChildren(...incoming.body.childNodes);
				query.resume(true);
				const kept = new Set(retained.map(({ current }) => current));
				this.Alpine.initTree(document.body, void 0, (element, skip) => {
					if (kept.has(element)) skip();
				});
			});
			await this.Alpine.nextTick();
			this.current(request, generation);
			restore();
			this.position(final, entry ?? (options.preserveScroll ? scroll : void 0), keptFocus);
			this.pages.clear();
			document.dispatchEvent(new Event("interact:url"));
			this.emit("interact:navigated", {
				...detail,
				url: final
			});
			return "enhanced";
		} catch (cause) {
			if (request.signal.aborted || generation !== this.generation || this.disposed) return "cancelled";
			request.abort();
			this.emit("interact:navigation-error", {
				...detail,
				cause
			});
			this.native(next.href, options.replace ?? false);
			return "native";
		} finally {
			releaseLayout();
			if (this.pending === request) {
				this.pending = void 0;
				query.resume(false);
				this.activity.finish();
				document.documentElement.removeAttribute("aria-busy");
			}
		}
	}
	dispose() {
		this.disposed = true;
		this.layoutOwner = void 0;
		for (const listener of this.layoutListeners) listener(false);
		this.layoutListeners.clear();
		this.pending?.abort();
		this.pending = void 0;
		this.activity.finish();
		this.pages.clear();
		this.history?.dispose();
		this.unregister();
		window.removeEventListener("pagehide", this.hide);
		document.documentElement.removeAttribute("aria-busy");
	}
	/** Let only the latest visit release viewport work after its positioning scope. */
	holdLayout() {
		const ready = this.layoutOwner === void 0;
		const hold = Symbol();
		this.layoutOwner = hold;
		if (ready) for (const listener of this.layoutListeners) listener(false);
		return () => {
			if (this.layoutOwner !== hold) return;
			this.layoutOwner = void 0;
			for (const listener of this.layoutListeners) listener(true);
		};
	}
	current(request, generation) {
		if (this.disposed || generation !== this.generation) request.abort();
		request.signal.throwIfAborted();
	}
	restore(entry) {
		if (this.history && (entry?.page === this.history.current.page || !entry && this.history.sameDocument())) {
			this.generation++;
			this.pending?.abort();
			this.history.acceptQuery(entry ?? this.history.current);
			pageUrl(window).restore();
			if (entry) window.scrollTo(entry.x, entry.y);
			document.dispatchEvent(new Event("interact:url"));
			return;
		}
		if (!entry || !this.history) {
			this.native(window.location.href, true);
			return;
		}
		this.targetEntry = entry;
		this.visit(window.location.href, { history: true }).then((result) => {
			if (result === "cancelled" && this.targetEntry === entry && !this.pending) this.history?.cancel(entry);
		});
	}
	position(url, scroll, keptFocus) {
		if (!keptFocus) {
			const focus = document.querySelector("[autofocus]") ?? document.querySelector("main, [role=\"main\"]");
			if (focus) {
				const tabindex = focus.getAttribute("tabindex");
				if (tabindex === null) focus.setAttribute("tabindex", "-1");
				focus.focus({ preventScroll: true });
				if (tabindex === null) focus.addEventListener("blur", () => focus.removeAttribute("tabindex"), { once: true });
			}
		}
		if (scroll) {
			window.scrollTo(scroll.x, scroll.y);
			return;
		}
		let fragment = null;
		try {
			fragment = document.getElementById(decodeURIComponent(url.hash.slice(1)));
		} catch {
			fragment = null;
		}
		if (url.hash && fragment) fragment.scrollIntoView();
		else window.scrollTo(0, 0);
	}
	emit(name, detail, cancelable = false) {
		return document.dispatchEvent(new CustomEvent(name, {
			bubbles: true,
			cancelable,
			detail
		}));
	}
};

// resources/ts/navigation/links.ts
/** Only ordinary same-document-context HTTP links participate in enhanced visits. */
function linkDestination(link, event, options = {}) {
	if (event && (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) || link.hasAttribute("download") || link.target && link.target.toLowerCase() !== "_self" || link.relList.contains("external") || !link.hasAttribute("href") || !destination(link.href, true)) return;
	const url = new URL(link.href);
	if (!options.fragments && url.pathname === window.location.pathname && url.search === window.location.search && (url.hash || window.location.hash)) return;
	return url;
}
/** Mark the exact page and optional URL ancestors independently of queries and fragments. */
function updateCurrent(link, trail = false) {
	const url = new URL(link.href, window.location.href);
	const path = (value) => value.replace(/\/+$/, "") || "/";
	const linkPath = path(url.pathname);
	const currentPath = path(window.location.pathname);
	const sameOrigin = url.origin === window.location.origin;
	const current = sameOrigin && linkPath === currentPath;
	if (current) link.setAttribute("aria-current", "page");
	else if (link.getAttribute("aria-current") === "page") link.removeAttribute("aria-current");
	link.toggleAttribute("data-interact-active-trail", trail && sameOrigin && (current || linkPath !== "/" && currentPath.startsWith(`${linkPath}/`)));
}

// resources/ts/navigation/alpine.ts
const navigationModifiers = [
	"hover",
	"preserve-scroll",
	"trail",
	"no-prefetch"
];
/**
* Install document navigation and discover opted-in regions outside Alpine components.
*
* Retained island clients receive fresh request context through the supplied callback.
* The controller is shared with the existing Interact directive dispatcher.
*/
function installNavigation(Alpine, refresh, defaults) {
	const controller = new NavigationController(Alpine, refresh, void 0, void 0, defaults);
	Alpine.addInitSelector(() => navigationSelector(Alpine.prefixed("interact:navigate")));
	Alpine.addInitSelector(() => `[${Alpine.prefixed("interact:persist").replaceAll(":", "\\:")}]`);
	return controller;
}
/** Discover opted-in links outside x-data with supported modifiers in any order. */
function navigationSelector(attribute) {
	const selectors = [];
	const append = (name, remaining) => {
		const escaped = name.replaceAll(":", "\\:").replaceAll(".", "\\.");
		selectors.push("[" + escaped + "]");
		for (const modifier of remaining) append(`${name}.${modifier}`, remaining.filter((value) => value !== modifier));
	};
	append(attribute, navigationModifiers);
	return selectors.join(",");
}
/** Register page directives through Interact's existing Alpine directive dispatcher. */
function navigationBinding(controller, element, value, modifiers, expression) {
	if (value === "asset") {
		assetPolicy(element, controller.assetAttribute());
		if (modifiers.length || expression !== "reload" && expression !== "persist") throw new Error("Invalid head asset policy.");
		return () => {};
	}
	if (value === "persist") {
		if (modifiers.length || !expression.trim()) throw new Error("x-interact:persist requires a literal nonempty key without modifiers.");
		return () => {};
	}
	if (!(element instanceof HTMLAnchorElement) || expression.trim() || modifiers.some((modifier) => !navigationModifiers.includes(modifier))) throw new Error("x-interact:navigate requires a link, no expression, and only hover, preserve-scroll, trail, or no-prefetch modifiers.");
	const current = () => updateCurrent(element, modifiers.includes("trail"));
	current();
	const observer = new MutationObserver(() => {
		release();
		cancel();
		current();
	});
	observer.observe(element, {
		attributes: true,
		attributeFilter: ["href"]
	});
	document.addEventListener("interact:url", current);
	let pressed;
	let hovered;
	let releaseTimer;
	const release = () => {
		clearTimeout(releaseTimer);
		pressed?.controller.abort();
		pressed = void 0;
		document.removeEventListener("mouseup", released, true);
		document.removeEventListener("mousedown", release, true);
		document.removeEventListener("keydown", release, true);
		window.removeEventListener("blur", release);
		window.removeEventListener("pointercancel", release);
		element.removeEventListener("dragstart", release);
	};
	const released = (event) => {
		if (event.button !== 0) return;
		if (event.target instanceof Node && element.contains(event.target)) {
			clearTimeout(releaseTimer);
			releaseTimer = setTimeout(release, 0);
		} else release();
	};
	const click = (event) => {
		const url = linkDestination(element, event);
		clearTimeout(timer);
		if (url) {
			event.preventDefault();
			const attempt = pressed ?? hovered;
			controller.visit(url.href, { preserveScroll: modifiers.includes("preserve-scroll") }, attempt?.url === url.href ? attempt.controller.signal : void 0);
		}
		cancel();
		release();
	};
	element.addEventListener("click", click);
	let timer;
	const cancel = () => {
		clearTimeout(timer);
		hovered?.controller.abort();
		hovered = void 0;
	};
	const press = (event) => {
		release();
		const url = linkDestination(element, event);
		if (!url) {
			cancel();
			return;
		}
		const controllerForPress = hovered?.url === url.href ? hovered.controller : new AbortController();
		if (hovered?.controller === controllerForPress) hovered = void 0;
		cancel();
		pressed = {
			url: url.href,
			controller: controllerForPress
		};
		controller.prefetch(url.href, controllerForPress.signal);
		document.addEventListener("mouseup", released, true);
		document.addEventListener("mousedown", release, true);
		document.addEventListener("keydown", release, true);
		window.addEventListener("blur", release);
		window.addEventListener("pointercancel", release);
		element.addEventListener("dragstart", release);
	};
	const prefetch = () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const url = linkDestination(element);
			if (!url || pressed?.url === url.href || hovered?.url === url.href) return;
			cancel();
			hovered = {
				url: url.href,
				controller: new AbortController()
			};
			controller.prefetch(url.href, hovered.controller.signal);
		}, 60);
	};
	if (!modifiers.includes("no-prefetch")) element.addEventListener("mousedown", press);
	if (modifiers.includes("hover") && !modifiers.includes("no-prefetch")) {
		element.addEventListener("mouseenter", prefetch);
		element.addEventListener("focus", prefetch);
		element.addEventListener("mouseleave", cancel);
		element.addEventListener("blur", cancel);
		window.addEventListener("blur", cancel);
	}
	return () => {
		cancel();
		release();
		observer.disconnect();
		document.removeEventListener("interact:url", current);
		element.removeEventListener("click", click);
		element.removeEventListener("mousedown", press);
		element.removeEventListener("mouseenter", prefetch);
		element.removeEventListener("focus", prefetch);
		element.removeEventListener("mouseleave", cancel);
		element.removeEventListener("blur", cancel);
		window.removeEventListener("blur", cancel);
	};
}

// resources/ts/dom/ownership.ts
/** Resolve the nearest island owner from the current DOM, including moved and detached nodes. */
function ownsIslandElement(root, element) {
	return root.contains(element) && element.closest("[data-interact-id]") === root;
}

// resources/ts/events/actions.ts
/** Validate runtime-owned listener metadata without trusting arbitrary root attributes. */
function actionListeners(value) {
	return record(value) && Object.entries(value).every(([event, methods]) => event === event.trim() && /^[a-z][a-z0-9:-]*$/.test(event) && Array.isArray(methods) && methods.length > 0 && methods.every((method) => typeof method === "string" && method.length > 0) && new Set(methods).size === methods.length);
}
/**
* Connects one mounted island's declared actions to page-wide browser events.
*
* Native propagation determines delivery; payloads are copied at receipt and PHP
* remains responsible for parameter binding, type checks, and authorization.
*/
var ActionEvents = class {
	invoke;
	failed;
	lifetime = new AbortController();
	listeners = {};
	disposed = false;
	constructor(listeners, invoke, failed) {
		this.invoke = invoke;
		this.failed = failed;
		this.update(listeners);
	}
	/** Replace concrete names only after accepting new server-owned prop values. */
	update(listeners) {
		if (this.disposed || equal(this.listeners, listeners)) return;
		this.lifetime.abort();
		this.lifetime = new AbortController();
		this.listeners = listeners;
		for (const [name, methods] of Object.entries(listeners)) window.addEventListener(name, (event) => {
			try {
				const detail = event instanceof CustomEvent ? event.detail ?? {} : {};
				if (!state(detail)) throw new Error("Invalid browser event detail.");
				for (const method of methods) this.invoke(method, name, clone(detail)).catch(this.failed);
			} catch (cause) {
				this.failed(cause);
			}
		}, { signal: this.lifetime.signal });
	}
	/** Release every page-wide listener when the owning client leaves the document. */
	dispose() {
		this.disposed = true;
		this.lifetime.abort();
	}
};

// resources/ts/realtime/island.ts
/**
* Tracks one island's invalidations without sending drafts or erasing validation feedback.
*
* The existing request lifecycle clears stale generations only after authoritative
* rendering. Provider notifications and explicit display updates remain independent.
*/
var RealtimeIsland = class {
	root;
	bridge;
	coordinator;
	eligible;
	membership;
	endpoint;
	generation = 0;
	timer;
	running = false;
	disposed = false;
	lifetime = new AbortController();
	id;
	feedback;
	constructor(root, bridge, coordinator, eligible) {
		this.root = root;
		this.bridge = bridge;
		this.coordinator = coordinator;
		this.eligible = eligible;
		this.id = root.dataset.interactId ?? "";
		this.feedback = bridge.realtime;
		root.ownerDocument.addEventListener("visibilitychange", () => this.flush(), { signal: this.lifetime.signal });
	}
	/** Reconcile server-owned declarations after successful renders and renderless updates. */
	update(metadata, csrf) {
		if (this.disposed) return;
		const endpoint = metadata ? JSON.stringify([metadata.endpoint, csrf]) : void 0;
		if (endpoint !== this.endpoint || !metadata?.subscriptions.length) {
			this.membership?.dispose();
			this.membership = void 0;
			this.endpoint = endpoint;
		}
		if (metadata?.subscriptions.length) {
			if (this.membership) this.membership.update(metadata);
			else this.membership = this.coordinator.join(this, metadata, csrf);
		} else {
			this.feedback.status = "disabled";
			this.feedback.error = null;
			this.feedback.stale = false;
		}
	}
	/** Retain renewed proofs when a compatible layout survives navigation. */
	refreshContext(csrf) {
		if (this.membership) this.update(this.membership.current(), csrf);
	}
	/** Deliver each declared behavior once even when event filters overlap. */
	receive(message, matches) {
		if (this.disposed) return;
		const modes = new Set(matches.map((entry) => entry.mode));
		if (modes.has("refresh")) this.invalidate();
		if (modes.has("event")) this.root.dispatchEvent(new CustomEvent("interact:push", {
			detail: {
				id: message.id,
				topic: message.topic,
				event: message.event,
				detail: message.detail
			},
			bubbles: true
		}));
		if (modes.has("stream") && message.display) this.bridge.receiveStream({
			...message.display,
			version: 1,
			id: this.id
		});
	}
	/** Retain invalidations until the island can safely render accepted application state. */
	invalidate() {
		this.generation++;
		this.feedback.stale = true;
		this.flush();
	}
	/** Recheck eligibility from Alpine effects and lifecycle transitions without polling. */
	flush() {
		if (this.disposed || !this.feedback.stale) return;
		const eligible = this.eligible();
		if (this.running || this.timer || this.root.ownerDocument.visibilityState === "hidden" || !eligible) return;
		this.timer = setTimeout(() => {
			this.timer = void 0;
			if (this.disposed || this.root.ownerDocument.visibilityState === "hidden" || !this.eligible()) return;
			this.running = true;
			this.bridge.sync().finally(() => {
				this.running = false;
				this.flush();
			});
		}, 100);
	}
	/** Capture the invalidation generation before an ordinary HTTP request begins. */
	begin() {
		return this.generation;
	}
	/** Renderless results and changes arriving after request start cannot clear stale status. */
	accepted(rendered, generation) {
		if (rendered && generation === this.generation) this.feedback.stale = false;
		this.flush();
	}
	/** Release subscription ownership and ignore late asynchronous delivery. */
	dispose() {
		this.disposed = true;
		clearTimeout(this.timer);
		this.lifetime.abort();
		this.membership?.dispose();
	}
};

// resources/ts/streaming/receiver.ts
/**
* Owns display targets for one island and validates adapter data before touching the DOM.
*
* Transport adapters may deliver only provisional display messages. Signed state and
* terminal request results remain exclusive to the normal request lifecycle.
*/
var StreamReceiver = class {
	root;
	active;
	targets = /* @__PURE__ */ new Map();
	/** Bind message delivery to this island and its disposal state. */
	constructor(root, active) {
		this.root = root;
		this.active = active;
	}
	/** Register a display-only target with the host Alpine instance's lifecycle operation. */
	bind(element, name, modifiers, prefix, update) {
		if (!identifier$1(name) || modifiers.some((modifier) => modifier !== "html") || modifiers.length > 1 || element === this.root || this.targets.has(element)) throw new Error("x-interact:stream requires a literal name and optional .html modifier on an island descendant.");
		this.assertAncestors(element, prefix);
		this.assertDisplay(element, prefix, element);
		const observer = new MutationObserver(() => {
			target.dirty = true;
		});
		const target = {
			element,
			observer,
			dirty: false,
			name,
			html: modifiers.includes("html"),
			prefix,
			update
		};
		this.targets.set(element, target);
		observer.observe(element, {
			childList: true,
			attributes: true,
			subtree: true
		});
		return () => {
			observer.disconnect();
			this.targets.delete(element);
		};
	}
	/** Accept a normalized adapter message for this island, ignoring removed targets. */
	receive(value) {
		if (!this.active()) return;
		if (!streamMessage(value) || value.id !== this.root.dataset.interactId) throw new Error("Invalid stream message.");
		if (value.type === "event") {
			this.root.dispatchEvent(new CustomEvent("interact:stream", {
				detail: {
					name: value.name,
					detail: value.detail
				},
				bubbles: true
			}));
			return;
		}
		const updates = [];
		for (const [element, target] of this.targets) {
			if (target.name !== value.to || !ownsIslandElement(this.root, element)) continue;
			this.assertAncestors(element, target.prefix);
			const mutated = target.observer.takeRecords().length > 0;
			if (target.dirty || mutated) {
				this.assertDisplay(element, target.prefix, element);
				target.dirty = false;
			}
			if (target.html !== value.html) throw new Error("Stream content must match the target text or .html mode.");
			const fragment = document.createDocumentFragment();
			if (value.html) {
				const template = document.createElement("template");
				template.innerHTML = value.content;
				this.assertDisplay(template.content, target.prefix);
				fragment.append(template.content);
			} else fragment.append(document.createTextNode(value.content));
			updates.push({
				target,
				fragment
			});
		}
		for (const { target, fragment } of updates) {
			const added = new Set(fragment.childNodes);
			target.update(fragment, value.replace);
			target.dirty ||= target.observer.takeRecords().some((record) => record.type !== "childList" || record.target !== target.element || [...record.addedNodes].some((node) => !added.has(node)));
		}
	}
	/** Release target closures on island disposal, including adapters retaining an old bridge. */
	dispose() {
		for (const target of this.targets.values()) target.observer.disconnect();
		this.targets.clear();
	}
	/** Check surrounding ownership even when the verified target content is unchanged. */
	assertAncestors(element, prefix) {
		for (let ancestor = element; ancestor && ancestor !== this.root; ancestor = ancestor.parentElement) if ([...ancestor.attributes].some(({ name }) => name === `${prefix}interact:ignore` || name.startsWith(`${prefix}modelable`))) throw new Error("Stream targets cannot overwrite widget-owned DOM.");
	}
	/** Reject executable markup, controls, and runtime regions before insertion or replacement. */
	assertDisplay(scope, prefix, target) {
		const elements = [...scope.querySelectorAll("*")];
		if (scope instanceof Element) elements.unshift(scope);
		for (const element of elements) {
			if (element.matches("script, style, link, iframe, object, embed, template, form, input, select, textarea, button, [contenteditable]")) throw new Error("Stream targets and fragments must contain display-only markup.");
			for (const { name } of element.attributes) if (name.startsWith("data-interact-") || name.startsWith(`${prefix}model`) || name === `${prefix}ignore` || name.startsWith("on") || name.startsWith(`${prefix}interact:`) && !(element === target && (name === `${prefix}interact:stream` || name === `${prefix}interact:stream.html`))) throw new Error("Stream content cannot introduce controls or runtime-owned regions.");
		}
	}
};

// resources/ts/pagination/links.ts
/**
* Enhance only helper-generated links owned by this island, independently of template markup.
* Native navigation retains modified clicks, explicit destinations, and application handlers.
*/
function paginationLinks(root, writable, apply, failed) {
	const click = (event) => {
		if (!(event.target instanceof Element)) return;
		const link = event.target.closest("a");
		if (!(link instanceof HTMLAnchorElement) || !ownsIslandElement(root, link) || [...link.attributes].some((attribute) => attribute.name.startsWith("x-interact:navigate"))) return;
		const destination = linkDestination(link, event, { fragments: true });
		if (!destination || destination.origin !== window.location.origin || destination.pathname !== window.location.pathname || destination.hash && !destination.hash.startsWith("#interact-pagination-")) return;
		try {
			for (const marker of root.querySelectorAll("template[data-interact-pagination]")) {
				if (!ownsIslandElement(root, marker)) continue;
				const targets = JSON.parse(marker.getAttribute("data-interact-pagination") ?? "{}");
				if (!record(targets)) throw new Error("Invalid pagination targets.");
				const changes = targets[destination.pathname + destination.search + destination.hash];
				if (changes === void 0) continue;
				if (!pagingChanges(changes, writable())) throw new Error("Invalid pagination state.");
				event.preventDefault();
				apply(changes);
				return;
			}
		} catch (cause) {
			event.preventDefault();
			failed(cause);
		}
	};
	root.addEventListener("click", click);
	return () => root.removeEventListener("click", click);
}
/** Validate paging edits against explicit writable declarations without requiring URL ownership. */
function pagingChanges(value, writable) {
	if (!record(value)) return false;
	const entries = Object.entries(value);
	const positions = entries.filter(([key]) => {
		const name = key.split(".").at(-1);
		return name === "page" || name === "cursor";
	});
	const position = positions[0];
	if (positions.length !== 1 || !position) return false;
	const owner = position[0].split(".").slice(0, -1).join(".");
	return entries.every(([key, item]) => {
		const parts = key.split(".");
		const name = parts.pop();
		const type = name === "page" || name === "limit" ? "int" : "string";
		return parts.join(".") === owner && name !== void 0 && [
			"page",
			"cursor",
			"sort",
			"direction",
			"limit"
		].includes(name) && writable[key]?.type === type && (type === "int" ? typeof item === "number" && Number.isSafeInteger(item) && item > 0 : typeof item === "string");
	});
}

// resources/ts/loading/trigger.ts
/**
* Schedules one initial load without retrying failures or surviving root disposal.
*
* Visibility controls automatic work only. Explicit sync remains available independently
* and stops this trigger before submitting its own initialization request.
*/
var LoadTrigger = class {
	root;
	load;
	lifetime = new AbortController();
	observer;
	releaseLayout;
	visible;
	disposed = false;
	/** Observe visibility or schedule startup work after the client has registered. */
	constructor(root, mode, load) {
		this.root = root;
		this.load = load;
		this.visible = mode === "defer" || typeof IntersectionObserver === "undefined";
		if (mode === "manual") return;
		if (mode === "lazy" && typeof IntersectionObserver !== "undefined") {
			const host = root.ownerDocument.defaultView;
			const service = host ? navigation(host) : void 0;
			if (service?.observeLayout) this.releaseLayout = service.observeLayout((ready) => this.observe(ready));
			else this.observe(true);
		}
		root.ownerDocument.addEventListener("visibilitychange", () => this.schedule(), { signal: this.lifetime.signal });
		queueMicrotask(() => this.schedule());
	}
	/** Release scheduled work and observation before an explicit load or removal. */
	dispose() {
		this.disposed = true;
		this.lifetime.abort();
		this.releaseLayout?.();
		this.observer?.disconnect();
	}
	/** Discard old viewport records and observe again only after navigation positions the page. */
	observe(ready) {
		this.observer?.disconnect();
		this.observer = void 0;
		this.visible = false;
		if (!ready || this.disposed) return;
		this.observer = new IntersectionObserver((entries, observer) => {
			if (this.observer !== observer || this.disposed) return;
			for (const entry of entries) if (entry.target === this.root) this.visible = entry.isIntersecting;
			this.schedule();
		});
		this.observer.observe(this.root);
	}
	/** Start once while connected and visible; the request owner handles all failures. */
	schedule() {
		if (this.disposed || !this.visible || !this.root.isConnected || this.root.ownerDocument.visibilityState === "hidden") return;
		this.dispose();
		this.load();
	}
};

// resources/ts/effects/expiry.ts
const documents$1 = /* @__PURE__ */ new WeakMap();
/**
* Offer one native reload prompt per page visit after uncanceled expiry feedback.
*
* Bookkeeping belongs to the document so independent islands share the allowance.
*/
function presentExpiry(root, failure, effects) {
	if (!root.isConnected || ![
		"snapshot_expired",
		"session_changed",
		"csrf_failed"
	].includes(failure.code)) return;
	const document = root.ownerDocument;
	let state = documents$1.get(document);
	if (!state) {
		state = { shown: false };
		documents$1.set(document, state);
		const visit = state;
		document.addEventListener("interact:navigated", () => {
			visit.shown = false;
		});
	}
	if (state.shown) return;
	state.shown = true;
	effects.confirmReload();
}

// resources/ts/uploads/size.ts
/**
* Describe an advertised byte ceiling using binary units without exposing a raw counter.
*/
function displaySize(bytes) {
	const units = [
		"bytes",
		"KiB",
		"MiB",
		"GiB",
		"TiB",
		"PiB"
	];
	const exponent = Math.min(units.length - 1, Math.floor(Math.log2(bytes) / 10));
	return `${(bytes / 1024 ** exponent).toLocaleString(void 0, { maximumFractionDigits: 2 })} ${units[exponent] ?? "bytes"}`;
}

// resources/ts/diagnostics/output.ts
/** Validate optional output before it reaches the development viewer. */
function diagnosticOutput(value) {
	return record(value) && typeof value.output === "string" && value.output.length <= 786432 && typeof value.truncated === "boolean" && typeof value.viewer === "boolean";
}
/** Require a valid diagnostic extension when an envelope includes one. */
function diagnosticEnvelope(value) {
	return record(value) && (!("diagnostics" in value) || diagnosticOutput(value.diagnostics));
}
const documents = /* @__PURE__ */ new WeakMap();
/**
* Identifies one transport read so concurrent streams cannot mix their output.
*
* Creating a request does not create UI or retain response data. Only explicitly
* enabled, validated diagnostic output starts the document-owned viewer.
*/
var DiagnosticRequest = class {
	id;
	state;
	sequence;
	constructor(id) {
		this.id = id;
		let state = documents.get(document);
		if (!state) {
			state = { sequence: 0 };
			documents.set(document, state);
		}
		this.state = state;
		this.sequence = ++state.sequence;
	}
	/** Display validated output only when the server enables the built-in viewer. */
	show(value) {
		if (!value.viewer) return;
		this.state.viewer ??= new OutputViewer(this.state);
		this.state.viewer.append(this.sequence, this.id, value);
	}
};
/**
* Displays the latest diagnostic request outside island and Alpine ownership.
*
* Dumps become inert text inside a sandboxed frame. Styles use DOM properties,
* require no inline stylesheet or executable dump scripts, and ship in both bundles.
*/
var OutputViewer = class {
	state;
	host = document.createElement("aside");
	shadow = this.host.attachShadow({ mode: "open" });
	frame = document.createElement("iframe");
	status = document.createElement("p");
	summary = document.createElement("span");
	copyButton = control("Copy island debug", "Copy");
	toggle = control("Close island debug", "Hide");
	sequence = 0;
	output = "";
	truncated = false;
	frameLoading = false;
	pendingDocument;
	constructor(state) {
		this.state = state;
		this.host.setAttribute("aria-label", "Island debug");
		Object.assign(this.host.style, {
			boxSizing: "border-box",
			display: "block",
			position: "fixed",
			inset: "auto 1rem 1rem auto",
			width: "var(--interact-debug-width, 48rem)",
			maxWidth: "calc(100vw - 2rem)",
			maxHeight: "60vh",
			overflow: "auto",
			zIndex: "var(--interact-debug-z-index, 2147483647)",
			border: "1px solid var(--interact-debug-border-color, light-dark(#d5dbe7, #363e50))",
			borderRadius: "var(--interact-debug-radius, 12px)",
			boxShadow: "0 16px 64px #0004, 0 2px 8px #0002",
			background: "var(--interact-debug-background, Canvas)",
			color: "var(--interact-debug-color, CanvasText)",
			font: "13px/1.5 var(--interact-debug-font-family, system-ui, sans-serif)"
		});
		const header = document.createElement("div");
		Object.assign(header.style, {
			display: "flex",
			alignItems: "center",
			justifyContent: "space-between",
			flexWrap: "wrap",
			gap: "12px",
			padding: "12px 16px",
			background: "var(--interact-debug-background, light-dark(#f7f8fc, #1c2331))"
		});
		const heading = document.createElement("div");
		Object.assign(heading.style, {
			display: "flex",
			alignItems: "center",
			gap: "8px"
		});
		const icon = document.createElement("span");
		icon.textContent = "</>";
		icon.setAttribute("aria-hidden", "true");
		Object.assign(icon.style, {
			font: "600 12px ui-monospace, monospace",
			padding: "4px 5px",
			borderRadius: "6px",
			color: "var(--interact-debug-accent-color, light-dark(#6550c5, #b7abff))",
			background: "var(--interact-debug-background, light-dark(#eeebff, #302b49))"
		});
		const title = document.createElement("strong");
		title.textContent = "Island debug";
		title.style.fontSize = "14px";
		heading.append(icon, title);
		const actions = document.createElement("div");
		Object.assign(actions.style, {
			display: "flex",
			gap: "6px"
		});
		this.copyButton.addEventListener("click", () => {
			this.copy();
		});
		const clear = control("Clear island debug", "Clear");
		clear.addEventListener("click", () => this.clear());
		actions.append(this.copyButton, clear, this.toggle);
		header.append(heading, actions);
		const metadata = document.createElement("div");
		Object.assign(metadata.style, {
			display: "flex",
			alignItems: "center",
			justifyContent: "space-between",
			gap: "12px",
			padding: "8px 16px",
			borderBlock: "1px solid var(--interact-debug-border-color, light-dark(#e8ebf2, #2b3344))",
			color: "var(--interact-debug-color, light-dark(#667085, #a2aec3))",
			font: "11px/1.5 ui-monospace, monospace"
		});
		this.status.setAttribute("role", "status");
		this.status.setAttribute("aria-live", "polite");
		Object.assign(this.status.style, {
			margin: "0",
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		});
		this.summary.style.whiteSpace = "nowrap";
		metadata.append(this.status, this.summary);
		this.frame.title = "Captured island output";
		this.frame.setAttribute("sandbox", "");
		this.frame.setAttribute("referrerpolicy", "no-referrer");
		Object.assign(this.frame.style, {
			width: "100%",
			height: "var(--interact-debug-height, min(24rem, 40vh))",
			verticalAlign: "top",
			border: "0",
			background: "Canvas"
		});
		this.toggle.addEventListener("click", () => {
			this.frame.hidden = !this.frame.hidden;
			this.controls();
		});
		this.frame.addEventListener("load", () => {
			this.frameLoading = false;
			this.paint();
		});
		this.shadow.append(header, metadata);
		document.addEventListener("interact:navigating", () => this.clear());
		document.addEventListener("keydown", (event) => {
			if (event.key !== "Escape" || event.defaultPrevented || !this.host.isConnected || this.frame.hidden) return;
			this.frame.hidden = true;
			this.controls();
		});
	}
	/** Append only this request's bounded output without taking application focus. */
	append(sequence, id, value) {
		if (sequence < this.sequence) return;
		if (sequence !== this.sequence) {
			this.output = "";
			this.truncated = false;
			this.sequence = sequence;
			this.frame.hidden = false;
		}
		const combined = this.output + value.output;
		this.output = combined.slice(0, 786432);
		this.truncated ||= value.truncated || combined.length > this.output.length;
		this.status.textContent = `Island ${id}${this.truncated ? " — output truncated" : ""}`;
		this.status.title = this.status.textContent;
		this.status.style.color = this.truncated ? "light-dark(#9b5700, #e8bf80)" : "inherit";
		this.summary.textContent = `${(new TextEncoder().encode(this.output).length / 1024).toFixed(1)} KB`;
		this.copyButton.textContent = "Copy";
		this.copyButton.disabled = !navigator.clipboard;
		this.copyButton.style.opacity = this.copyButton.disabled ? "0.5" : "1";
		this.copyButton.title = this.copyButton.disabled ? "Copy requires a secure browser context" : "Copy captured output";
		if (!this.host.isConnected) document.body.append(this.host);
		const override = getComputedStyle(this.host).getPropertyValue("--interact-debug-color-scheme").trim();
		const inherited = [
			"light",
			"dark",
			"light dark",
			"dark light"
		].includes(override) ? override : getComputedStyle(document.documentElement).colorScheme;
		const scheme = inherited.includes("dark") && !inherited.includes("light") ? "dark" : inherited.includes("light") && !inherited.includes("dark") ? "light" : "light dark";
		this.host.style.colorScheme = scheme;
		this.frame.style.colorScheme = scheme;
		const pre = document.createElement("pre");
		pre.textContent = outputText(this.output);
		this.pendingDocument = `<!doctype html><meta name="color-scheme" content="${scheme}"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">` + pre.outerHTML;
		this.paint();
		if (!this.frame.isConnected) this.shadow.append(this.frame);
		this.controls();
	}
	/** Serialize frame navigations and retain only the latest cumulative document while loading. */
	paint() {
		if (this.frameLoading || this.pendingDocument === void 0) return;
		this.frameLoading = true;
		this.frame.srcdoc = this.pendingDocument;
		this.pendingDocument = void 0;
	}
	/** Release content and invalidate in-flight requests when the document changes. */
	clear() {
		this.sequence = ++this.state.sequence;
		this.output = "";
		this.truncated = false;
		this.frame.remove();
		this.frameLoading = false;
		this.pendingDocument = void 0;
		this.frame.removeAttribute("srcdoc");
		this.status.textContent = "";
		this.summary.textContent = "";
		this.host.remove();
	}
	controls() {
		const label = this.frame.hidden ? "Open island debug" : "Close island debug";
		this.toggle.textContent = this.frame.hidden ? "Show" : "Hide";
		this.toggle.setAttribute("aria-label", label);
		this.toggle.title = label;
		this.toggle.setAttribute("aria-expanded", String(!this.frame.hidden));
	}
	/** Copy only inert text and keep clipboard failures local to the viewer. */
	async copy() {
		try {
			await navigator.clipboard.writeText(outputText(this.output));
			this.copyButton.textContent = "Copied";
		} catch {
			this.copyButton.textContent = "Copy failed";
		}
	}
};
/** Build compact, labelled controls that remain usable without application styles. */
function control(label, text) {
	const button = document.createElement("button");
	button.setAttribute("aria-label", label);
	button.textContent = text;
	button.type = "button";
	Object.assign(button.style, {
		minHeight: "32px",
		padding: "5px 10px",
		border: "1px solid var(--interact-debug-border-color, light-dark(#d5dbe7, #3b4458))",
		borderRadius: "6px",
		background: "var(--interact-debug-background, light-dark(#fff, #252e3e))",
		color: "inherit",
		font: "500 12px/1.5 var(--interact-debug-font-family, system-ui, sans-serif)",
		cursor: "pointer"
	});
	return button;
}
/** Extract CakePHP's formatted text in an inert template; never mount captured HTML. */
function outputText(output) {
	if (!/class=["'][^"']*\bcake-debug/.test(output)) return output;
	const template = document.createElement("template");
	template.innerHTML = output;
	for (const element of template.content.querySelectorAll("script, style")) element.remove();
	return template.content.textContent ?? "";
}

// resources/ts/transport/failure.ts
const definitions = {
	snapshot_expired: {
		recovery: "reload",
		message: "This page has expired. Preserve your draft, then reload."
	},
	session_changed: {
		recovery: "reload",
		message: "Your session has changed. Preserve your draft, then reload."
	},
	invalid_snapshot: {
		recovery: "reload",
		message: "This page can no longer update. Preserve your draft, then reload."
	},
	unauthenticated: {
		recovery: "authenticate",
		message: "Sign in again, then reload this page."
	},
	csrf_failed: {
		recovery: "reload",
		message: "The security token is no longer valid. Preserve your draft, then reload."
	},
	forbidden: {
		recovery: "none",
		message: "You no longer have permission to perform this operation."
	},
	invalid_request: {
		recovery: "retry",
		message: "The update was rejected. Check your input before submitting again."
	},
	upload_too_large: {
		recovery: "retry",
		message: "The upload exceeds the server size limit. Choose a smaller file."
	},
	server_error: {
		recovery: "retry",
		message: "The server could not complete the response. Check the result before trying again."
	},
	http_error: {
		recovery: "none",
		message: "The update could not be completed."
	},
	network_error: {
		recovery: "retry",
		message: "The connection failed. Check the result before trying again."
	},
	unexpected_redirect: {
		recovery: "reload",
		message: "The update redirected unexpectedly. Preserve your draft, then reload."
	},
	invalid_response: {
		recovery: "reload",
		message: "The server returned an invalid update. Preserve your draft, then reload."
	},
	cancelled: {
		recovery: "none",
		message: "The island was removed. The server operation may still have completed."
	},
	client_error: {
		recovery: "reload",
		message: "The page could not apply the update. Preserve your draft, then reload."
	}
};
const serverStatuses = {
	snapshot_expired: 409,
	session_changed: 409,
	invalid_snapshot: 409,
	unauthenticated: 401,
	csrf_failed: 403,
	forbidden: 403,
	invalid_request: 400,
	upload_too_large: 413,
	server_error: 500,
	http_error: 0
};
/**
* Rejects a request with the same safe failure data exposed through Alpine and events.
*
* The original cause remains available for debugging without becoming user-facing text.
*/
var IslandRequestError = class extends Error {
	failure;
	/**
	* Keep the public failure and optional diagnostic cause on one rejected request.
	*/
	constructor(failure, options) {
		super(failure.message, options);
		this.failure = failure;
		this.name = "IslandRequestError";
	}
};
/**
* Build local fallback feedback without reflecting untrusted response or exception text.
*/
function requestError(code, status, cause) {
	return new IslandRequestError({
		code,
		status,
		...definitions[code]
	}, { cause });
}
/**
* Classify an HTTP failure even when application middleware returns its own error document.
*/
function httpCode(status) {
	if (status >= 500) return "server_error";
	if (status === 400) return "invalid_request";
	if (status === 413) return "upload_too_large";
	if (status === 401) return "unauthenticated";
	if (status === 403) return "forbidden";
	return "http_error";
}
/**
* Recognize only declared server codes before indexing their expected HTTP statuses.
*/
function serverCode(value) {
	return typeof value === "string" && Object.hasOwn(serverStatuses, value);
}
/**
* Validate versioned server feedback; legacy or HTML responses use safe status fallbacks.
*/
async function readFailure(result, diagnostics) {
	const fallback = requestError(httpCode(result.status), result.status);
	if (!result.headers.get("content-type")?.includes("application/json")) return fallback;
	let value;
	try {
		value = await result.json();
	} catch {
		return fallback;
	}
	const failure = failurePayload(value, result.status);
	if (failure.failure.code !== "invalid_response" && failureEnvelope(value) && value.diagnostics) diagnostics?.show(value.diagnostics);
	return failure;
}
/** Require a versioned failure frame before accepting it as a streaming terminal. */
function failureEnvelope(value) {
	return record(value) && diagnosticEnvelope(value) && value.version === 1 && record(value.error) && typeof value.error.code === "string" && typeof value.error.message === "string" && value.error.message.length > 0;
}
/** Validate parsed server feedback independently of JSON or streaming transport. */
function failurePayload(value, status) {
	if (!record(value) || value.version !== 1) return requestError(httpCode(status), status);
	if (!failureEnvelope(value)) return requestError("invalid_response", status);
	const error = value.error;
	if (!serverCode(error.code)) return requestError("invalid_response", status);
	const expected = serverStatuses[error.code];
	if (error.code === "server_error" && status < 500 || error.code === "http_error" && (status < 400 || status >= 500 || [
		400,
		401,
		403,
		413
	].includes(status)) || expected !== 0 && error.code !== "server_error" && expected !== status) return requestError("invalid_response", status);
	return new IslandRequestError({
		code: error.code,
		message: error.message,
		status,
		recovery: definitions[error.code].recovery
	});
}

// resources/ts/uploads/fields.ts
/**
* Owns browser file selections independently of JSON drafts and native input lifetimes.
*
* Reactive field handles survive morphs. Raw files and abort controllers stay outside
* Alpine state, while accepted server references map back to stable local item IDs.
*/
var UploadFields = class {
	submit;
	owns;
	fields;
	revision = 0;
	accepted;
	selections = /* @__PURE__ */ new Map();
	serverIds = /* @__PURE__ */ new Map();
	bindings = /* @__PURE__ */ new Map();
	disposed = false;
	/**
	* Create reactive feedback handles while retaining browser bytes outside Alpine state.
	*/
	constructor(metadata, reactive, submit, owns) {
		this.submit = submit;
		this.owns = owns;
		this.accepted = metadata;
		const fields = {};
		for (const [name, declaration] of Object.entries(metadata)) {
			const selection = reactive({ files: declaration.files.map((file) => ({
				...file,
				status: "ready",
				progress: 100
			})) });
			fields[name] = reactive({
				get files() {
					return selection.files;
				},
				set files(value) {
					selection.files = value;
				},
				get pending() {
					return selection.files.some((file) => file.status === "queued" || file.status === "uploading");
				},
				get progress() {
					if (!selection.files.length || selection.files.some((file) => file.progress === null)) return null;
					const total = selection.files.reduce((sum, file) => sum + Math.max(1, file.size), 0);
					return Math.round(selection.files.reduce((sum, file) => sum + Math.max(1, file.size) * (file.progress ?? 0), 0) / total);
				},
				cancel: (id) => this.cancel(name, id),
				remove: (id) => this.remove(name, id),
				retry: (id) => this.retry(name, id)
			});
			for (const file of declaration.files) this.serverIds.set(file.id, file.id);
		}
		this.fields = reactive(fields);
	}
	/**
	* Bind a native chooser without restoring a filename into its protected value.
	*/
	bind(input, binding) {
		const declaration = this.accepted[binding.path];
		if (!declaration || binding.timing !== "defer" || binding.delay !== 250 || input.multiple !== declaration.multiple) throw new Error("File inputs require a declared upload, matching multiple, and no timing modifiers.");
		if (this.bindings.has(input)) throw new Error("Use one upload binding per input.");
		const entry = {
			field: binding.path,
			required: input.required,
			seen: [],
			change: () => this.capture(input)
		};
		this.bindings.set(input, entry);
		input.addEventListener("change", entry.change);
		this.refresh();
		return () => {
			input.removeEventListener("change", entry.change);
			input.required = entry.required;
			this.bindings.delete(input);
		};
	}
	/**
	* Capture chooser values before actions, including selections without change events.
	*/
	captureAll() {
		for (const input of this.bindings.keys()) this.capture(input);
	}
	/**
	* Use the latest server-advertised ceiling when a queued selection starts transferring.
	*/
	maximum(field) {
		return this.accepted[field]?.maxSize;
	}
	/**
	* Check accepted slots when queued work starts; later selections do not reserve capacity.
	*/
	full(field) {
		const declaration = this.accepted[field];
		return Boolean(declaration?.multiple && declaration.files.length >= declaration.maxFiles);
	}
	/**
	* Match ordinary pending feedback and block polling while selections need attention.
	*/
	pending() {
		return Object.values(this.fields).some((field) => field.pending);
	}
	/**
	* Require explicit correction of failed selections before an application action.
	*/
	blocked() {
		return Object.values(this.fields).some((field) => field.files.some((file) => file.status === "failed"));
	}
	/**
	* Restore native required constraints after accepted selections or PHP clears.
	*/
	refresh() {
		for (const [input, binding] of this.bindings) {
			if (!this.owns(input)) continue;
			const field = this.fields[binding.field];
			input.required = binding.required && !field?.files.some((file) => file.status !== "failed");
		}
	}
	/**
	* Mark a queued item active, or indicate it was explicitly discarded before execution.
	*/
	start(job) {
		if (job.kind === "remove") return true;
		const file = this.item(job.field, job.localId);
		if (!file || job.signal.aborted) return false;
		file.status = "uploading";
		return true;
	}
	/**
	* Publish byte progress only to the current selection generation.
	*/
	progress(job, value) {
		if (job.kind !== "stage") return;
		const file = this.item(job.field, job.localId);
		if (file) file.progress = value;
	}
	/**
	* Reconcile accepted references without replacing newer queued browser selections.
	*/
	accept(metadata, job) {
		for (const [name, declaration] of Object.entries(metadata)) {
			const field = this.fields[name];
			if (!field) throw new Error("The server returned an undeclared upload field.");
			const previous = this.accepted[name]?.files ?? [];
			const added = declaration.files.find((file) => !previous.some((old) => old.id === file.id));
			if (job?.kind === "stage" && job.field === name && added && this.item(name, job.localId)) this.serverIds.set(job.localId, added.id);
			const ready = declaration.files.map((file) => {
				const local = [...this.serverIds].find(([, server]) => server === file.id)?.[0] ?? file.id;
				this.serverIds.set(local, file.id);
				this.selections.delete(local);
				return {
					...file,
					id: local,
					status: "ready",
					progress: 100
				};
			});
			if (job?.kind === "stage" && job.field === name && !added) {
				const rejected = this.item(name, job.localId);
				if (rejected) {
					rejected.status = "failed";
					this.revision++;
				}
			}
			const local = field.files.filter((file) => file.status !== "ready" && !ready.some((accepted) => accepted.id === file.id));
			field.files = [...ready, ...local];
		}
		const retained = new Set(Object.values(this.fields).flatMap((field) => field.files.map((file) => file.id)));
		for (const id of this.serverIds.keys()) if (!retained.has(id)) this.serverIds.delete(id);
		this.accepted = metadata;
		this.refresh();
	}
	/**
	* Drop all retained browser bytes and cancel in-flight transfers on island disposal.
	*/
	dispose() {
		this.disposed = true;
		for (const selection of this.selections.values()) selection.controller.abort();
		this.selections.clear();
		this.serverIds.clear();
		for (const [input, binding] of this.bindings) input.removeEventListener("change", binding.change);
		this.bindings.clear();
		for (const field of Object.values(this.fields)) field.files = [];
	}
	/**
	* Retain newly chosen bytes and queue transfers before clearing the native chooser.
	*/
	capture(input) {
		const binding = this.bindings.get(input);
		if (!binding || input.disabled || !this.owns(input)) return;
		const files = Array.from(input.files ?? []);
		if (files.length === binding.seen.length && files.every((file, index) => file === binding.seen[index])) return;
		binding.seen = files;
		if (!files.length) return;
		this.revision++;
		if (!this.accepted[binding.field]?.multiple) this.cancel(binding.field);
		const field = this.fields[binding.field];
		if (!field) return;
		for (const file of files) {
			const id = crypto.randomUUID();
			this.selections.set(id, {
				field: binding.field,
				file,
				controller: new AbortController()
			});
			field.files.push({
				id,
				name: file.name,
				size: file.size,
				status: "queued",
				progress: 0
			});
			this.transfer(id);
		}
		input.value = "";
		binding.seen = [];
		this.refresh();
	}
	/**
	* Find feedback by its stable browser identity across server renders.
	*/
	item(field, id) {
		return this.fields[field]?.files.find((file) => file.id === id);
	}
	/**
	* Stage one retained selection and publish a failed prerequisite before queued saves.
	*/
	async transfer(id) {
		const selection = this.selections.get(id);
		if (!selection || this.disposed) return {
			ok: false,
			error: requestError("cancelled", null).failure
		};
		const result = await this.submit({
			kind: "stage",
			field: selection.field,
			localId: id,
			file: selection.file,
			signal: selection.controller.signal
		});
		const item = this.item(selection.field, id);
		if (item && item.status !== "ready" && item.status !== "failed") {
			item.status = "failed";
			this.revision++;
		}
		this.refresh();
		return result;
	}
	/**
	* Abort unfinished selections and invalidate saves that depended on them.
	*/
	cancel(fieldName, id) {
		const field = this.fields[fieldName];
		if (!field) return;
		const cancelled = field.files.filter((file) => file.status !== "ready" && (id === void 0 || file.id === id));
		if (cancelled.length) this.revision++;
		for (const file of cancelled) {
			this.selections.get(file.id)?.controller.abort();
			this.selections.delete(file.id);
		}
		field.files = field.files.filter((file) => !cancelled.includes(file));
		this.refresh();
	}
	/**
	* Remove an accepted server reference or discard an unfinished browser selection.
	*/
	async remove(name, id) {
		const serverId = id === void 0 ? void 0 : this.serverIds.get(id) ?? this.accepted[name]?.files.find((file) => file.id === id)?.id;
		this.cancel(name, id);
		if (id !== void 0 && serverId === void 0) return { ok: true };
		this.revision++;
		return this.submit({
			kind: "remove",
			field: name,
			...serverId === void 0 ? {} : { id: serverId }
		});
	}
	/**
	* Repeat only explicitly selected failed transfers using their retained browser bytes.
	*/
	async retry(name, id) {
		const files = this.fields[name]?.files.filter((file) => file.status === "failed" && (id === void 0 || file.id === id)) ?? [];
		return (await Promise.all(files.map((file) => {
			const selection = this.selections.get(file.id);
			if (!selection) return Promise.resolve({
				ok: false,
				error: requestError("cancelled", null).failure
			});
			selection.controller = new AbortController();
			file.status = "queued";
			file.progress = 0;
			this.refresh();
			return this.transfer(file.id);
		}))).find((result) => !result.ok) ?? { ok: true };
	}
};

// resources/ts/uploads/transport.ts
/**
* Transfer multipart bytes through the existing endpoint with native upload progress.
*
* XMLHttpRequest is limited to file transfer; normal island updates retain fetch.
* A completed byte count is not accepted until the response passes normal validation.
*/
const postUpload = (endpoint, csrf, payload, file, signal, progress) => new Promise((resolve, reject) => {
	if (signal.aborted) {
		reject(requestError("cancelled", null));
		return;
	}
	const xhr = new XMLHttpRequest();
	const abort = () => xhr.abort();
	const cleanup = () => {
		signal.removeEventListener("abort", abort);
		xhr.onload = xhr.onerror = xhr.onabort = xhr.ontimeout = null;
		xhr.upload.onprogress = null;
	};
	xhr.upload.onprogress = (event) => progress(event.lengthComputable && event.total > 0 ? Math.min(100, Math.round(event.loaded / event.total * 100)) : null);
	xhr.onload = () => {
		cleanup();
		if (xhr.responseURL && new URL(xhr.responseURL).href !== new URL(endpoint).href) {
			reject(requestError("unexpected_redirect", xhr.status || null));
			return;
		}
		if (xhr.status === 0) {
			reject(requestError("network_error", null));
			return;
		}
		const headers = new Headers({ "Content-Type": xhr.getResponseHeader("Content-Type") ?? "" });
		const interact = xhr.getResponseHeader("Interact");
		if (interact !== null) headers.set("Interact", interact);
		resolve(new Response([
			204,
			205,
			304
		].includes(xhr.status) ? null : xhr.responseText, {
			status: xhr.status,
			headers
		}));
	};
	xhr.onerror = xhr.ontimeout = () => {
		cleanup();
		reject(requestError("network_error", null));
	};
	xhr.onabort = () => {
		cleanup();
		reject(requestError("cancelled", null));
	};
	try {
		xhr.open("POST", endpoint);
		xhr.withCredentials = true;
		xhr.setRequestHeader("Accept", "application/json");
		xhr.setRequestHeader("Interact", "true");
		xhr.setRequestHeader("X-CSRF-Token", csrf);
		signal.addEventListener("abort", abort, { once: true });
		const data = new FormData();
		data.set("payload", JSON.stringify(payload));
		data.set("file", file);
		xhr.send(data);
	} catch (cause) {
		cleanup();
		reject(requestError("network_error", null, cause));
	}
});

// resources/ts/bindings/form-submissions.ts
/**
* Protects declarative native forms while their accepted submissions settle.
*
* Locks belong to one island and follow surviving forms or stable native IDs.
* Temporary DOM changes are released around morphs so server-authored disabled
* states remain authoritative; no particular PHP form helper is involved.
*/
var FormSubmissions = class {
	root;
	onFailure;
	observer;
	submissions = /* @__PURE__ */ new Set();
	/**
	* Restrict form and submitter ownership to the current island root.
	*/
	constructor(root, onFailure) {
		this.root = root;
		this.onFailure = onFailure;
		this.observer = new MutationObserver((records) => {
			this.readChanges(records);
			this.refresh();
		});
	}
	/**
	* Accept a form once, capture through the bridge, then protect its submitters.
	*/
	submit(form, attribute, expression, invoke) {
		if ([...this.submissions].some((entry) => entry.form === form)) return;
		const entry = {
			form,
			key: form.id || null,
			attribute,
			expression,
			buttons: /* @__PURE__ */ new Map(),
			busy: form.getAttribute("aria-busy"),
			protected: false
		};
		this.submissions.add(entry);
		const release = () => {
			this.readChanges(this.observer.takeRecords());
			this.observer.disconnect();
			this.restore(entry);
			this.submissions.delete(entry);
			this.refresh();
		};
		try {
			const result = invoke();
			this.refresh();
			Promise.resolve(result).then(release, (cause) => {
				release();
				this.onFailure(cause);
			});
		} catch (cause) {
			release();
			this.onFailure(cause);
		}
	}
	/**
	* Release temporary mutations before a server render establishes new DOM state.
	*/
	beforeMorph() {
		this.readChanges(this.observer.takeRecords());
		this.observer.disconnect();
		for (const entry of this.submissions) this.restore(entry);
	}
	/**
	* Reapply outstanding locks to owned forms and their current submit buttons.
	*/
	refresh() {
		this.readChanges(this.observer.takeRecords());
		this.observer.disconnect();
		if (this.submissions.size === 0) return;
		const forms = Array.from(this.root.querySelectorAll("form"));
		const submitters = Array.from(this.root.querySelectorAll("button,input")).filter((button) => (button instanceof HTMLButtonElement || button instanceof HTMLInputElement) && (button.type === "submit" || button instanceof HTMLInputElement && button.type === "image"));
		for (const entry of this.submissions) {
			if (!this.owns(entry.form) && entry.key !== null) {
				const replacement = forms.find((form) => this.owns(form) && form.id === entry.key && form.getAttribute(entry.attribute) === entry.expression);
				if (replacement) entry.form = replacement;
			}
			if (!this.owns(entry.form)) continue;
			if (!entry.protected) entry.busy = entry.form.getAttribute("aria-busy");
			entry.protected = true;
			entry.form.setAttribute("aria-busy", "true");
			for (const button of submitters) {
				if (button.form !== entry.form || !this.owns(button)) continue;
				if (!entry.buttons.has(button)) entry.buttons.set(button, button.disabled);
				button.disabled = true;
			}
		}
		if (this.submissions.size) this.observer.observe(this.root, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ["disabled"]
		});
	}
	/**
	* Restore surviving DOM state when the owning island is disposed.
	*/
	dispose() {
		this.beforeMorph();
		this.submissions.clear();
	}
	/**
	* Remember application disabled changes separately from our temporary lock.
	*/
	readChanges(records) {
		for (const record of records) {
			const button = record.target;
			if (!(button instanceof HTMLButtonElement || button instanceof HTMLInputElement) || record.type !== "attributes") continue;
			for (const entry of this.submissions) if (entry.buttons.has(button)) entry.buttons.set(button, button.disabled);
		}
	}
	/**
	* Check native DOM ownership without crossing independently managed child islands.
	*/
	owns(element) {
		return ownsIslandElement(this.root, element);
	}
	/**
	* Restore only mutations still owned by this submission.
	*/
	restore(entry) {
		if (!entry.protected) return;
		entry.protected = false;
		for (const [button, disabled] of entry.buttons) if (this.owns(button) && button.disabled) button.disabled = disabled;
		entry.buttons.clear();
		if (this.owns(entry.form)) {
			if (entry.busy === null) entry.form.removeAttribute("aria-busy");
			else entry.form.setAttribute("aria-busy", entry.busy);
		}
	}
};

// resources/ts/bindings/form-names.ts
/**
* Resolve a native form name relative to its literal array-state path.
*
* Empty brackets describe a list leaf, never an implicit row index. Bookkeeping
* fields belong to CakePHP's native request handling rather than island drafts.
*/
function formName(base, name) {
	if (!name) return null;
	const list = name.endsWith("[]");
	const source = list ? name.slice(0, -2) : name;
	if (!/^[a-zA-Z_][a-zA-Z0-9_]*(?:(?:\.[a-zA-Z0-9_-]+)|(?:\[[a-zA-Z0-9_-]+\]))*$/.test(source)) throw new Error("Invalid or ambiguous form control name.");
	const relative = source.replace(/\[([a-zA-Z0-9_-]+)\]/g, ".$1");
	const parts = path(relative);
	if ([
		"_csrfToken",
		"_Token",
		"_method"
	].includes(parts[0] ?? "")) return null;
	const resolved = base ? `${base}.${relative}` : relative;
	path(resolved);
	return {
		path: resolved,
		list
	};
}
/**
* Observe ownership changes without responding to feedback text or presentation.
*/
function modelNamesChanged(records, prefix) {
	return records.some((record) => {
		if (record.type === "attributes") {
			const name = record.attributeName ?? "";
			return [
				"name",
				"form",
				"id",
				"type",
				"multiple",
				"data-interact-id"
			].includes(name) || [
				"model",
				"modelable",
				"interact:model",
				"interact:ignore"
			].some((directive) => name === `${prefix}${directive}` || name.startsWith(`${prefix}${directive}.`));
		}
		return [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches("input,select,textarea,form") || node.querySelector("input,select,textarea,form") !== null));
	});
}

// resources/ts/bindings/form-models.ts
/**
* Discovers native controls owned by one form and registers inferred models.
*
* Native form association includes external controls. Mutations and synchronous
* capture reconcile ownership before using the registry; values still flow
* through the same draft, timing, and reconciliation code as explicit models.
*/
var FormModels = class {
	root;
	form;
	binding;
	prefix;
	bind;
	observer;
	registrations = /* @__PURE__ */ new Map();
	candidates;
	pending = true;
	constructor(root, form, binding, prefix, bind, onChange) {
		this.root = root;
		this.form = form;
		this.binding = binding;
		this.prefix = prefix;
		this.bind = bind;
		this.observer = new MutationObserver((records) => {
			if (modelNamesChanged(records, this.prefix)) {
				this.candidates = void 0;
				onChange();
			}
		});
		try {
			this.refresh();
		} catch (cause) {
			this.dispose();
			throw cause;
		}
		this.observer.observe(root, {
			subtree: true,
			childList: true,
			attributes: true
		});
	}
	/**
	* Reconcile names, form associations, explicit overrides, and island boundaries.
	*/
	refresh(releaseOnly = false) {
		if (modelNamesChanged(this.observer.takeRecords(), this.prefix)) this.candidates = void 0;
		if (this.candidates === void 0) {
			this.candidates = this.discover();
			this.pending = true;
		}
		if (!this.pending) return;
		for (const [control, registration] of this.registrations) {
			const candidate = this.candidates.get(control);
			if (candidate?.path === registration.path && candidate.list === registration.list) continue;
			registration.release();
			this.registrations.delete(control);
		}
		if (releaseOnly) return;
		for (const [control, name] of this.candidates) {
			if (this.registrations.has(control)) continue;
			this.registrations.set(control, {
				...name,
				release: this.bind(control, {
					...this.binding,
					path: name.path
				}, name.list)
			});
		}
		this.pending = false;
	}
	/** Cache ownership discovery across both refresh passes until relevant DOM mutations arrive. */
	discover() {
		const candidates = /* @__PURE__ */ new Map();
		const grouped = /* @__PURE__ */ new Set();
		if (this.owns(this.form)) for (const element of this.form.elements) {
			if (!isControl(element) || !this.eligible(element)) continue;
			if (element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type) || element instanceof HTMLSelectElement && element.multiple) grouped.add(element.name.replace(/\[\]$/, "").replace(/\[([a-zA-Z0-9_-]+)\]/g, ".$1"));
			if (this.hasDirective(element, "interact:model")) continue;
			const name = formName(this.binding.path, element.name);
			if (name) candidates.set(element, name);
		}
		for (const [control, name] of candidates) if (control instanceof HTMLInputElement && control.type === "hidden" && grouped.has(name.path.slice(this.binding.path.length + 1))) candidates.delete(control);
		return candidates;
	}
	/**
	* Release every inferred model and its pending work with the form directive.
	*/
	dispose() {
		this.observer.disconnect();
		for (const registration of this.registrations.values()) registration.release();
		this.registrations.clear();
		this.candidates = void 0;
	}
	owns(element) {
		return ownsIslandElement(this.root, element);
	}
	hasDirective(element, directive) {
		return element.getAttributeNames().some((name) => name === `${this.prefix}${directive}` || name.startsWith(`${this.prefix}${directive}.`));
	}
	eligible(control) {
		if (!this.owns(control) || this.hasDirective(control, "model")) return false;
		if (control instanceof HTMLInputElement && [
			"submit",
			"reset",
			"button",
			"image",
			"file"
		].includes(control.type)) return false;
		for (let ancestor = control; ancestor && ancestor !== this.root; ancestor = ancestor.parentElement) if (this.hasDirective(ancestor, "interact:ignore") || this.hasDirective(ancestor, "modelable")) return false;
		return true;
	}
};
/**
* Narrow native form elements without including fieldsets, buttons, or objects.
*/
function isControl(element) {
	return element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement;
}

// resources/ts/bindings/model.ts
/**
* Parse model modifiers without evaluating the writable path as JavaScript.
*
* Only live bindings accept debounce configuration; conflicting or misspelled
* modifiers fail at initialization instead of silently changing request timing.
*/
function modelBinding(expression, modifiers, debounce = 250) {
	path(expression);
	let timing = "defer";
	let delay = debounce;
	const seen = /* @__PURE__ */ new Set();
	for (let index = 0; index < modifiers.length; index++) {
		const modifier = modifiers[index];
		if (modifier === void 0 || seen.has(modifier)) throw new Error("Invalid x-interact:model modifiers.");
		seen.add(modifier);
		if (modifier === "live" || modifier === "blur" || modifier === "change") {
			if (timing !== "defer") throw new Error("Choose one x-interact:model synchronization mode.");
			timing = modifier;
		} else if (modifier === "debounce") {
			const duration = modifiers[index + 1];
			if (duration !== void 0 && /^\d+ms$/.test(duration)) {
				delay = Number(duration.slice(0, -2));
				index++;
			}
		} else throw new Error("Invalid x-interact:model modifier.");
	}
	if (seen.has("debounce") && timing !== "live" || delay > 6e4) throw new Error("Debounce requires a live model and a delay from 0 to 60000 ms.");
	return {
		path: expression,
		timing,
		delay: timing === "live" ? delay : 250,
		explicitDebounce: seen.has("debounce")
	};
}

// resources/ts/bindings/named-models.ts
/**
* Keeps expressionless native models attached to their current HTML name and form.
*
* Name resolution shares the form-binding grammar and island ownership boundary.
* Rebinding releases pending work before restoring the new field's draft; request
* capture flushes mutations synchronously rather than relying on observer timing.
*/
var NamedModels = class {
	root;
	prefix;
	bind;
	observer;
	registrations = /* @__PURE__ */ new Map();
	lifetime = new AbortController();
	pending = false;
	constructor(root, prefix, bind, onFailure) {
		this.root = root;
		this.prefix = prefix;
		this.bind = bind;
		const refresh = () => {
			try {
				this.refresh();
			} catch (cause) {
				onFailure(cause);
			}
		};
		this.observer = new MutationObserver((records) => {
			if (!modelNamesChanged(records, this.prefix)) return;
			this.pending = true;
			refresh();
		});
		this.observer.observe(root, {
			subtree: true,
			childList: true,
			attributes: true
		});
		root.addEventListener("change", refresh, {
			capture: true,
			signal: this.lifetime.signal
		});
	}
	/** Register only an explicitly requested shorthand; ordinary controls remain unbound. */
	register(control, modifiers, debounce) {
		if (this.registrations.has(control)) throw new Error("Use one x-interact:model binding per control.");
		this.refresh();
		const name = this.resolve(control);
		const entry = {
			modifiers,
			debounce,
			active: {
				...name,
				release: this.bind(control, modelBinding(name.path, modifiers, debounce), name.list)
			}
		};
		this.registrations.set(control, entry);
		return () => {
			entry.active?.release();
			this.registrations.delete(control);
		};
	}
	/** Resolve changed names before input handling, refresh, or an immediate submission. */
	refresh() {
		if (modelNamesChanged(this.observer.takeRecords(), this.prefix)) this.pending = true;
		if (!this.pending) return;
		const candidates = [];
		for (const [control, entry] of this.registrations) {
			let name;
			try {
				if (ownsIslandElement(this.root, control)) name = this.resolve(control);
			} catch (cause) {
				entry.active?.release();
				delete entry.active;
				throw cause;
			}
			const previous = entry.active;
			if (name && previous && name.path === previous.path && name.list === previous.list && name.type === previous.type && name.multiple === previous.multiple) continue;
			previous?.release();
			delete entry.active;
			if (name) candidates.push({
				control,
				name,
				entry
			});
		}
		for (const { control, name, entry } of candidates) {
			const binding = modelBinding(name.path, entry.modifiers, entry.debounce);
			entry.active = {
				...name,
				release: this.bind(control, binding, name.list)
			};
		}
		this.pending = false;
	}
	/** Cancel name observation and every binding owned by these directives. */
	dispose() {
		this.lifetime.abort();
		this.observer.disconnect();
		for (const entry of this.registrations.values()) entry.active?.release();
		this.registrations.clear();
	}
	resolve(control) {
		let base = "";
		const form = control.form;
		if (form && ownsIslandElement(this.root, form)) {
			const models = [...form.attributes].filter((attribute) => attribute.name === `${this.prefix}interact:model` || attribute.name.startsWith(`${this.prefix}interact:model.`));
			if (models.length > 1) throw new Error("Use one x-interact:model binding per form.");
			if (models[0]) {
				base = models[0].value;
				if (!base.trim()) throw new Error("Form models require an explicit state path.");
			}
		}
		const name = formName(base, control.name);
		if (!name) throw new Error("x-interact:model without an expression requires a nonempty, non-bookkeeping name.");
		return {
			...name,
			type: control.type,
			multiple: (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) && control.multiple
		};
	}
};

// resources/ts/bindings/control-values.ts
/**
* Read a native control into its writable property without sending a request.
*
* Checkbox groups and numeric controls use the declared PHP type metadata.
* Application validation and persistence remain server responsibilities.
*
* @throws Error For a locked property, unsafe path, or unsupported file binding.
*/
function captureControl(control, name, current, fields, list = false) {
	const first = path(name)[0];
	const field = first === void 0 ? void 0 : fields[name] ?? fields[first];
	if (!field) throw new Error("This state is not writable.");
	let value = control.value;
	if (control instanceof HTMLInputElement) {
		if (control.type === "file") throw new Error("File binding is not supported.");
		if (control.type === "radio" && !control.checked) return;
		if (control.type === "checkbox") {
			if (list || field.type === "array" && path(name).length === 1 || Array.isArray(read(current, name))) {
				const selected = read(current, name);
				const values = Array.isArray(selected) ? selected.filter((entry) => entry !== control.value) : [];
				value = control.checked ? [...values, control.value] : values;
			} else value = control.checked;
		}
	}
	if (control instanceof HTMLSelectElement && control.multiple) value = Array.from(control.selectedOptions, (option) => option.value);
	captureValue(value, name, current, fields);
}
/**
* Apply native numeric conversion and writable-path checks to any model source.
*/
function captureValue(value, name, current, fields) {
	const first = path(name)[0];
	const field = first === void 0 ? void 0 : fields[name] ?? fields[first];
	if (!field) throw new Error("This state is not writable.");
	if (field.type === "int" || field.type === "float") {
		if (value === "" && field.nullable) value = null;
		else if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)) && (field.type !== "int" || Number.isSafeInteger(Number(value)))) value = Number(value);
	}
	write(current, name, value);
}
/**
* Restore a surviving control from reconciled state after a server render.
*/
function refreshControl(control, name, current) {
	const value = read(current, name);
	if (control instanceof HTMLInputElement && ["checkbox", "radio"].includes(control.type)) control.checked = Array.isArray(value) ? value.includes(control.value) : control.type === "radio" ? value === control.value : value === true;
	else if (control instanceof HTMLSelectElement && control.multiple) for (const option of control.options) option.selected = Array.isArray(value) && value.includes(option.value);
	else if (!(control instanceof HTMLInputElement && control.type === "file")) control.value = value === null || value === void 0 ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

// resources/ts/bindings/controls.ts
/**
* Coordinates Alpine-registered native controls and custom values for one island.
*
* Bindings update local drafts immediately while explicit timing governs server
* synchronization. The same registry flushes current DOM values before actions,
* preserving submit-before-blur edits and independently owned child islands.
*/
var Controls = class {
	root;
	bridge;
	writable;
	onFailure;
	bindUpload;
	lifetime = new AbortController();
	models = /* @__PURE__ */ new Map();
	composing = /* @__PURE__ */ new WeakSet();
	submissions;
	timers = /* @__PURE__ */ new Map();
	forms = /* @__PURE__ */ new Map();
	names;
	/**
	* Attach owned draft events and route expression failures into island feedback.
	*/
	constructor(root, bridge, writable, onFailure, bindUpload) {
		this.root = root;
		this.bridge = bridge;
		this.writable = writable;
		this.onFailure = onFailure;
		this.bindUpload = bindUpload;
		this.submissions = new FormSubmissions(root, onFailure);
		for (const event of [
			"input",
			"change",
			"focusout",
			"compositionstart",
			"compositionend"
		]) root.addEventListener(event, (event) => this.handle(event), { signal: this.lifetime.signal });
	}
	/**
	* Register a native model for its Alpine directive's lifetime.
	*/
	bindModel(control, binding, list) {
		if (list === void 0) this.refreshNames();
		return this.register(control, {
			binding,
			custom: false,
			capture: () => captureControl(control, binding.path, this.bridge.state, this.writable(), list ?? false),
			refresh: () => refreshControl(control, binding.path, this.bridge.state)
		});
	}
	/**
	* Infer native control paths relative to explicitly writable array state.
	*/
	bindForm(form, binding, prefix) {
		const first = binding.path.split(".")[0] ?? "";
		const value = read(this.bridge.state, binding.path);
		if (this.writable()[first]?.type !== "array" || value !== void 0 && (value === null || typeof value !== "object")) throw new Error("Form models require writable array state.");
		if (this.forms.has(form)) throw new Error("Use one x-interact:model binding per form.");
		this.refreshNames();
		const models = new FormModels(this.root, form, binding, prefix, (control, inferred, list) => this.bindModel(control, inferred, list), () => {
			try {
				this.refreshNames();
			} catch (cause) {
				this.onFailure(cause);
			}
		});
		this.forms.set(form, models);
		return () => {
			models.dispose();
			this.forms.delete(form);
		};
	}
	/** Infer an explicitly bound native control's path from its current name and form. */
	bindNamedModel(control, modifiers, debounce, prefix) {
		this.refreshNames();
		this.names ??= new NamedModels(this.root, prefix, (element, binding, list) => element instanceof HTMLInputElement && element.type === "file" ? this.bindUpload(element, binding) : this.bindModel(element, binding, list), this.onFailure);
		return this.names.register(control, modifiers, debounce);
	}
	/**
	* Bind a widget's exposed value while retaining normal draft and timing behavior.
	*/
	bindCustomModel(element, binding, source) {
		return this.register(element, {
			binding,
			custom: true,
			capture: (enabled = true) => {
				const value = source.read();
				if (!enabled) return;
				if (value === void 0) {
					if (read(this.bridge.state, binding.path) === void 0) return;
					throw new Error("Custom models require JSON values.");
				}
				if (equal(value, read(this.bridge.state, binding.path))) return;
				captureValue(value, binding.path, this.bridge.state, this.writable());
			},
			refresh: () => {
				const value = read(this.bridge.state, binding.path);
				if (!equal(source.read(), value)) source.write(value);
			}
		});
	}
	/**
	* Capture reactive widget edits without echoing accepted server values as requests.
	*/
	customChanged(element) {
		const model = this.models.get(element);
		if (!model || !this.owns(element)) return;
		try {
			const before = read(this.bridge.state, model.binding.path);
			model.capture(!this.disabled(element));
			if (!equal(before, read(this.bridge.state, model.binding.path))) this.schedule(element, model.binding, model.binding.timing === "change" ? "change" : "input");
		} catch (cause) {
			this.onFailure(cause);
		}
	}
	/**
	* Register one source and release its unsent synchronization when removed.
	*/
	register(control, model) {
		if (this.models.has(control)) throw new Error("Use one x-interact:model binding per control.");
		model.refresh();
		this.models.set(control, model);
		return () => {
			if (this.models.get(control) !== model) return;
			this.models.delete(control);
			const pending = this.timers.get(model.binding.path);
			if (pending?.source === control) {
				clearTimeout(pending.timer);
				this.timers.delete(model.binding.path);
			}
		};
	}
	/**
	* Protect a form's expression while retaining native validation and Alpine scope.
	*/
	bindSubmit(form, attribute, expression, evaluate) {
		const listener = (event) => {
			if (event.target !== form || !this.owns(form)) return;
			event.preventDefault();
			this.submissions.submit(form, attribute, expression, () => evaluate(event));
		};
		form.addEventListener("submit", listener, { signal: this.lifetime.signal });
		return () => form.removeEventListener("submit", listener);
	}
	/**
	* Stop observing the root and cancel synchronization that has not been sent.
	*/
	dispose() {
		this.lifetime.abort();
		this.names?.dispose();
		for (const form of this.forms.values()) form.dispose();
		this.forms.clear();
		this.clearPending();
		this.models.clear();
		this.submissions.dispose();
	}
	/**
	* Apply reconciled state to surviving registered controls after a server render.
	*/
	refresh() {
		this.refreshNames();
		this.submissions.refresh();
		for (const [, model] of this.controls()) model.refresh();
	}
	/**
	* Release form mutations before a server render establishes new DOM state.
	*/
	beforeMorph() {
		this.submissions.beforeMorph();
	}
	/**
	* Capture native and custom values even before their edit effects have run.
	*/
	captureAll() {
		this.refreshNames();
		for (const [, model] of this.controls()) model.capture();
	}
	/**
	* Flush custom values before reconciliation without replacing native event-captured drafts.
	*/
	captureCustom() {
		for (const [, model] of this.controls()) if (model.custom) model.capture();
	}
	/**
	* Cancel unsent debounce timers when an explicit request supersedes them.
	*/
	clearPending() {
		this.timers.forEach(({ timer }) => clearTimeout(timer));
		this.timers.clear();
	}
	/**
	* Keep background polling from flushing a scheduled model synchronization.
	*/
	hasPending() {
		return this.timers.size > 0;
	}
	/**
	* Update registered drafts and schedule only their declared synchronization mode.
	*/
	handle(event) {
		try {
			this.refreshNames();
		} catch (cause) {
			this.onFailure(cause);
			return;
		}
		const control = event.target;
		if (event.type === "focusout" && control instanceof HTMLElement && this.owns(control)) {
			for (const [element, model] of this.controls()) if (model.custom && element.contains(control) && !(event instanceof FocusEvent && event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) try {
				model.capture();
				this.schedule(element, model.binding, "focusout");
			} catch (cause) {
				this.onFailure(cause);
			}
		}
		if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) || !this.owns(control) || this.disabled(control)) return;
		const model = this.models.get(control);
		if (!model || model.custom) return;
		if (event.type === "compositionstart") this.composing.add(control);
		if (event.type === "compositionend") this.composing.delete(control);
		try {
			model.capture();
		} catch (cause) {
			this.onFailure(cause);
			return;
		}
		this.schedule(control, model.binding, event.type === "compositionend" ? "input" : event.type, this.composing.has(control) || event instanceof InputEvent && event.isComposing);
	}
	/**
	* Schedule edits and recheck their source before delayed synchronization.
	*/
	schedule(element, binding, event, composing = false) {
		if (this.bridge.paused) return;
		const selection = !this.models.get(element)?.custom && (element instanceof HTMLSelectElement || element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type));
		const immediateSelection = binding.timing === "live" && selection && !binding.explicitDebounce;
		if (binding.timing === "blur" && event === "focusout" || binding.timing === "change" && event === "change" || immediateSelection && event === "change") this.bridge.sync();
		if (binding.timing === "live" && !immediateSelection && (selection ? event === "change" : event === "input" || event === "compositionstart")) {
			clearTimeout(this.timers.get(binding.path)?.timer);
			this.timers.delete(binding.path);
			if (composing) return;
			this.timers.set(binding.path, {
				source: element,
				timer: setTimeout(() => {
					this.timers.delete(binding.path);
					if (!this.owns(element) || this.disabled(element)) return;
					this.bridge.sync();
				}, binding.delay)
			});
		}
	}
	/**
	* Select enabled registered models without crossing nested island ownership.
	*/
	controls() {
		return [...this.models].filter(([control]) => this.owns(control) && !this.disabled(control));
	}
	/**
	* Resolve ownership from the current DOM, including controls moved between islands.
	*/
	owns(element) {
		return ownsIslandElement(this.root, element);
	}
	/**
	* Honor native disabled controls and explicitly disabled custom model wrappers.
	*/
	disabled(element) {
		return element.hasAttribute("disabled") || element.matches(":disabled");
	}
	/**
	* Flush discovery synchronously so immediate actions see newly associated controls.
	*/
	refreshNames() {
		for (const form of this.forms.values()) form.refresh(true);
		for (const form of this.forms.values()) form.refresh();
		this.names?.refresh();
	}
};

// resources/ts/dom/markup.ts
/**
* Parse server markup into a single root belonging to the expected island.
*
* Application templates remain responsible for escaping; this is an ownership
* check, not an HTML sanitizer.
*
* @throws Error If the response would replace another island or introduce multiple roots.
*/
function readRoot(html, id) {
	const template = document.createElement("template");
	template.innerHTML = html.trim();
	const replacement = template.content.firstElementChild;
	if (template.content.childElementCount !== 1 || !(replacement instanceof HTMLElement) || replacement.dataset.interactId !== id) throw new Error("Invalid island markup.");
	return replacement;
}

// resources/ts/scheduling/request-queue.ts
/**
* Serializes requests for one island while retaining action order.
*
* Pending synchronization requests coalesce; actions remain separate. Failures
* reject pending work without retrying operations whose server outcome is unknown.
*/
var RequestQueue = class {
	execute;
	onFailure;
	onChange;
	continueAfterFailure;
	pending = [];
	active;
	disposed = false;
	notifications = 0;
	/**
	* Bind execution and error reporting without coupling scheduling to fetch or DOM APIs.
	*/
	constructor(execute, onFailure, onChange, continueAfterFailure = () => false) {
		this.execute = execute;
		this.onFailure = onFailure;
		this.onChange = onChange;
		this.continueAfterFailure = continueAfterFailure;
	}
	/**
	* Queue an invocation and settle its promise after execution and response effects.
	*/
	enqueue(invocation, createLifecycle) {
		if (this.disposed) return Promise.reject(/* @__PURE__ */ new Error("Island was removed."));
		return new Promise((resolve, reject) => {
			const existing = invocation.urlRestore !== void 0 ? this.pending.find((task) => task.urlRestore !== void 0) : invocation.action === null && invocation.upload === void 0 ? this.pending.find((task) => task.action === null && task.urlRestore === void 0 && task.upload === void 0 && task.uploadRevision === invocation.uploadRevision) : void 0;
			this.notifications++;
			try {
				if (existing) {
					if (invocation.urlRestore) {
						existing.urlRestore = invocation.urlRestore;
						existing.urlEpoch = invocation.urlRestore.epoch;
					}
					existing.resolve.push(resolve);
					existing.reject.push(reject);
				} else {
					const task = {
						...invocation,
						resolve: [resolve],
						reject: [reject],
						lifecycle: createLifecycle?.()
					};
					this.pending.push(task);
					this.publish();
					task.lifecycle?.queued();
				}
				if (existing) this.publish();
			} finally {
				this.notifications--;
			}
			this.drain();
		});
	}
	/**
	* Reject unsent work; the owner remains responsible for aborting browser transport.
	*/
	dispose() {
		this.disposed = true;
		this.rejectPending(/* @__PURE__ */ new Error("Island was removed."));
		this.publish();
	}
	/**
	* Execute at most one invocation and propagate failures to every pending caller.
	*/
	async drain() {
		if (this.active || this.disposed || this.notifications) return;
		const task = this.pending.shift();
		if (!task) return;
		this.active = task;
		let failure = null;
		let discarded = [];
		try {
			task.lifecycle?.started();
			if (!this.disposed) await this.execute({
				action: task.action,
				args: task.args,
				...task.event === void 0 ? {} : { event: task.event },
				...task.navigationEpoch === void 0 ? {} : { navigationEpoch: task.navigationEpoch },
				...task.urlEpoch === void 0 ? {} : { urlEpoch: task.urlEpoch },
				...task.urlRestore ? { urlRestore: task.urlRestore } : {},
				...task.upload ? { upload: task.upload } : {},
				...task.uploadRevision === void 0 ? {} : { uploadRevision: task.uploadRevision }
			}, task.lifecycle);
		} catch (error) {
			const rejected = error instanceof Error ? error : /* @__PURE__ */ new Error("Island request failed.");
			failure = rejected;
			if (this.disposed) task.lifecycle?.result("cancelled");
			else task.lifecycle?.failed(rejected);
			if (!this.continueAfterFailure(rejected)) discarded = this.pending.splice(0);
		}
		this.notifications++;
		try {
			this.active = void 0;
			this.publish();
			if (failure !== null && !this.disposed && !this.continueAfterFailure(failure)) this.onFailure(failure);
			task.lifecycle?.finish(this.disposed);
			if (failure) {
				const rejected = failure;
				task.reject.forEach((reject) => reject(rejected));
				for (const pending of discarded) {
					pending.lifecycle?.finish(true);
					pending.reject.forEach((reject) => reject(rejected));
				}
			} else task.resolve.forEach((resolve) => resolve());
		} finally {
			this.notifications--;
		}
		this.drain();
	}
	/**
	* Publish one snapshot of accepted work, including the executing invocation.
	*/
	publish() {
		this.onChange(this.disposed ? [] : [...this.active ? [this.active] : [], ...this.pending]);
	}
	/**
	* Settle queued promises without sending another request after a failure or removal.
	*/
	rejectPending(error) {
		this.pending.splice(0).forEach((task) => {
			task.lifecycle?.finish(true);
			task.reject.forEach((reject) => reject(error));
		});
	}
};

// resources/ts/diagnostics/request-lifecycle.ts
const sequences = /* @__PURE__ */ new WeakMap();
/**
* Tracks one queue task without retaining payloads, histories, or raw exceptions.
*
* Queue transitions own its lifetime; the client records transport and application
* boundaries. Reentrant notifications stay ordered even if a listener removes an island.
*/
var RequestLifecycle = class {
	root;
	islandId;
	kind;
	requestId;
	action;
	queuedAt = performance.now();
	startedAt;
	sentAt;
	applyingAt;
	transport = null;
	httpStatus = null;
	stage = "queue";
	outcome;
	validation = false;
	failure = null;
	announced = false;
	finished = false;
	publishing = false;
	notifications = [];
	constructor(root, islandId, kind, action) {
		this.root = root;
		this.islandId = islandId;
		this.kind = kind;
		this.action = typeof action === "string" ? action : null;
		this.requestId = (sequences.get(root.ownerDocument) ?? 0) + 1;
		sequences.set(root.ownerDocument, this.requestId);
	}
	/** Announce acceptance once, including tasks cancelled by a reentrant listener. */
	queued() {
		if (this.announced) return;
		this.announced = true;
		this.emit({
			...this.identity(),
			phase: "queued"
		});
	}
	/** Begin execution; preparation may still prevent a transport attempt. */
	started() {
		this.startedAt = performance.now();
		this.stage = "prepare";
		this.emit({
			...this.identity(),
			phase: "started"
		});
	}
	/** Mark the actual browser transport invocation, without exposing its parameters. */
	sending(transport) {
		this.sentAt = performance.now();
		this.transport = transport;
		this.stage = "response";
	}
	/** Record the transport result before Interact reads and validates its envelope. */
	response(status) {
		this.httpStatus = status || null;
		this.emit({
			...this.identity(),
			phase: "response"
		});
	}
	/** Retain logical validation status, including SSE terminal HTTP-422 equivalents. */
	validated(status) {
		this.validation = status === 422;
		this.applyingAt = performance.now();
		this.stage = "apply";
	}
	/** Publish completed state, DOM, and effect handling without passing live state. */
	applied(rendered) {
		this.outcome = this.validation ? "validation" : "success";
		this.emit({
			...this.identity(),
			phase: "applied",
			rendered,
			outcome: this.outcome
		});
	}
	/** Record terminal handling that does not apply an island payload. */
	result(outcome) {
		this.outcome = outcome;
	}
	/** Snapshot safe feedback before application error listeners can mutate bridge data. */
	failed(error) {
		const failure = error instanceof IslandRequestError ? error.failure : requestError("client_error", null).failure;
		this.outcome = failure.code === "cancelled" ? "cancelled" : "failed";
		this.failure = this.outcome === "failed" ? Object.freeze({
			code: failure.code,
			message: failure.message,
			status: failure.status,
			recovery: failure.recovery
		}) : null;
	}
	/** Complete once after queue cleanup, including unsent discarded work. */
	finish(cancelled = false) {
		if (this.finished) return;
		this.finished = true;
		this.queued();
		const now = performance.now();
		const outcome = this.outcome ?? (cancelled ? "cancelled" : "success");
		const timings = Object.freeze({
			queueMs: (this.startedAt ?? now) - this.queuedAt,
			prepareMs: this.startedAt === void 0 ? null : (this.sentAt ?? now) - this.startedAt,
			responseMs: this.sentAt === void 0 ? null : (this.applyingAt ?? now) - this.sentAt,
			applyMs: this.applyingAt === void 0 ? null : now - this.applyingAt,
			totalMs: now - this.queuedAt
		});
		this.emit({
			...this.identity(now),
			phase: "finished",
			outcome,
			stage: this.stage,
			failure: this.failure,
			timings
		});
	}
	identity(now = performance.now()) {
		return {
			requestId: this.requestId,
			islandId: this.islandId,
			kind: this.kind,
			action: this.action,
			elapsedMs: now - this.queuedAt,
			transport: this.transport,
			httpStatus: this.httpStatus
		};
	}
	emit(detail) {
		this.notifications.push(Object.freeze(detail));
		if (this.publishing) return;
		this.publishing = true;
		try {
			for (let next = this.notifications.shift(); next; next = this.notifications.shift()) (this.root.isConnected ? this.root : this.root.ownerDocument).dispatchEvent(new CustomEvent(`interact:request-${next.phase}`, {
				detail: next,
				bubbles: true,
				composed: true
			}));
		} finally {
			this.publishing = false;
		}
	}
};

// resources/ts/scheduling/poller.ts
/**
* Runs one island's polling expression without overlapping or accumulating ticks.
*
* Visibility owns timer suspension; the client decides whether drafts and request
* feedback permit a tick. Disposal never cancels an already accepted server operation.
*/
var Poller = class {
	element;
	binding;
	eligible;
	invoke;
	onFailure;
	lifetime = new AbortController();
	observer;
	timer;
	intersecting;
	running = false;
	disposed = false;
	/**
	* Observe the declaration's visibility and wait one interval before its first tick.
	*/
	constructor(element, binding, eligible, invoke, onFailure) {
		this.element = element;
		this.binding = binding;
		this.eligible = eligible;
		this.invoke = invoke;
		this.onFailure = onFailure;
		this.intersecting = !binding.visible;
		if (binding.visible) {
			this.observer = new IntersectionObserver((entries) => {
				for (const entry of entries) {
					if (entry.target !== element) continue;
					this.intersecting = entry.isIntersecting;
					this.schedule();
				}
			});
			this.observer.observe(element);
		}
		element.ownerDocument.addEventListener("visibilitychange", () => this.schedule(), { signal: this.lifetime.signal });
		this.schedule();
	}
	/**
	* Release timers and visibility resources without reviving them on late completion.
	*/
	dispose() {
		this.disposed = true;
		this.lifetime.abort();
		this.observer?.disconnect();
		clearTimeout(this.timer);
	}
	/**
	* Begin a fresh interval only while the declaration can be seen and no tick is running.
	*/
	schedule() {
		clearTimeout(this.timer);
		this.timer = void 0;
		if (this.disposed || this.running || !this.intersecting || this.element.ownerDocument.visibilityState === "hidden") return;
		this.timer = setTimeout(() => {
			this.tick();
		}, this.binding.interval);
	}
	/**
	* Skip blocked work or await the expression before starting its next interval.
	*/
	async tick() {
		this.timer = void 0;
		this.running = true;
		try {
			if (this.eligible()) await this.invoke();
		} catch (cause) {
			if (!this.disposed) this.onFailure(cause);
		} finally {
			this.running = false;
			this.schedule();
		}
	}
};

// resources/ts/state/drafts.ts
/**
* Select writable values that differ from a baseline without coercing scalar types.
*
* Used both to prepare edits and to retain drafts changed after a request began.
*/
function changedWritable(current, baseline, fields) {
	const changes = {};
	for (const name of Object.keys(fields)) {
		const value = read(current, name);
		if (value !== void 0 && !equal(value, read(baseline, name))) changes[name] = value;
	}
	return changes;
}
/**
* Retain newer writable edits while accepting independent server changes within maps.
*
* Lists remain atomic on conflicting edits, except for server-only appends to an
* unchanged baseline prefix. No row identity is inferred from array indices.
*/
function newerWritable(current, sent, accepted, fields) {
	const changes = changedWritable(current, sent, fields);
	for (const name of Object.keys(changes)) {
		const value = reconcile(read(current, name), read(sent, name), read(accepted, name));
		if (value !== void 0) changes[name] = value;
	}
	return changes;
}
/** Merge independent map edits; newer local values own conflicts and explicit removals. */
function reconcile(current, sent, accepted) {
	if (equal(current, sent)) return accepted;
	if (current !== null && typeof current === "object" && !Array.isArray(current) && accepted !== null && typeof accepted === "object" && !Array.isArray(accepted) && sent !== null && typeof sent === "object" && (!Array.isArray(sent) || sent.length === 0)) {
		const baseline = Array.isArray(sent) ? {} : sent;
		const merged = { ...accepted };
		for (const key of /* @__PURE__ */ new Set([...Object.keys(baseline), ...Object.keys(current)])) {
			const value = reconcile(Object.hasOwn(current, key) ? current[key] : void 0, Object.hasOwn(baseline, key) ? baseline[key] : void 0, Object.hasOwn(accepted, key) ? accepted[key] : void 0);
			if (value === void 0) delete merged[key];
			else merged[key] = value;
		}
		return merged;
	}
	if (Array.isArray(current) && Array.isArray(sent) && Array.isArray(accepted) && current.length === sent.length && accepted.length >= sent.length && sent.every((value, index) => equal(value, accepted[index]))) return [...current, ...accepted.slice(sent.length)];
	return current;
}

// resources/ts/uploads/protocol.ts
/**
* Validate upload metadata before it can select fields or identify browser items.
*/
function uploadMetadata(value) {
	return record(value) && Object.entries(value).every(([field, entry]) => !forbidden.has(field) && record(entry) && typeof entry.multiple === "boolean" && typeof entry.maxSize === "number" && Number.isSafeInteger(entry.maxSize) && entry.maxSize > 0 && typeof entry.maxFiles === "number" && Number.isSafeInteger(entry.maxFiles) && entry.maxFiles > 0 && (entry.multiple || entry.maxFiles === 1) && Array.isArray(entry.files) && entry.files.every((file) => record(file) && typeof file.id === "string" && /^[a-f0-9]{32}$/.test(file.id) && typeof file.name === "string" && typeof file.size === "number" && Number.isSafeInteger(file.size) && file.size >= 0) && (entry.multiple || entry.files.length <= 1) && new Set(entry.files.map((file) => file.id)).size === entry.files.length);
}

// resources/ts/transport/protocol.ts
/**
* Validate browser-write metadata against the supported native PHP property types.
*/
function writable(value) {
	return record(value) && Object.entries(value).every(([key, entry]) => validPath(key) && record(entry) && typeof entry.type === "string" && [
		"string",
		"int",
		"float",
		"bool",
		"array"
	].includes(entry.type) && typeof entry.nullable === "boolean");
}
/**
* Validate field feedback shared by initial markup and accepted update responses.
*/
function validationErrors(value) {
	return record(value) && Object.values(value).every((entry) => Array.isArray(entry) && entry.every((message) => typeof message === "string"));
}
/**
* Check the complete update envelope before any server state or effects are applied.
*/
function response(value) {
	if (!diagnosticEnvelope(value)) return false;
	if (record(value) && "redirect" in value) return Object.keys(value).length === ("diagnostics" in value ? 4 : 3) && value.version === 1 && typeof value.id === "string" && redirect(value.redirect);
	return record(value) && value.version === 1 && (value.listeners === void 0 || actionListeners(value.listeners)) && (value.realtime === void 0 || realtimeMetadata(value.realtime)) && (value.url === void 0 || urlFields(value.url)) && (value.uploads === void 0 || uploadMetadata(value.uploads)) && typeof value.id === "string" && (typeof value.html === "string" || value.html === null) && typeof value.snapshot === "string" && value.snapshot.length > 0 && state(value.state) && (value.url === void 0 || urlState(value.state, value.url)) && writable(value.writable) && (value.download === void 0 || destination(value.download, true) && record(value.errors) && Object.keys(value.errors).length === 0) && validationErrors(value.errors) && (value.html !== null || Object.keys(value.errors).length === 0) && Array.isArray(value.events) && value.events.every((event) => record(event) && typeof event.name === "string" && /^[a-z][a-z0-9:-]*$/.test(event.name) && state(event.detail));
}
/** Match a validated result to its island and the status carrying its effects. */
function responseMatches(value, id, status) {
	return response(value) && value.id === id && (!("redirect" in value) && value.html !== null || status === 200);
}

// resources/ts/transport/metadata.ts
/**
* Read initial root attributes and reject malformed state or a cross-origin endpoint.
*
* @throws Error When the markup cannot safely initialize an island client.
*/
function readMetadata(root) {
	const errors = JSON.parse(root.dataset.interactErrors ?? "{}");
	if (!validationErrors(errors)) throw new Error("Invalid initial validation errors.");
	const listeners = JSON.parse(root.dataset.interactListeners ?? "{}");
	if (!actionListeners(listeners)) throw new Error("Invalid action listener metadata.");
	const realtime = root.dataset.interactRealtime === void 0 ? void 0 : JSON.parse(root.dataset.interactRealtime);
	if (realtime !== void 0 && !realtimeMetadata(realtime)) throw new Error("Invalid realtime metadata.");
	const loading = root.dataset.interactLoading;
	if (loading !== void 0 && realtime !== void 0) throw new Error("Pending islands cannot subscribe.");
	if (loading !== void 0 && loading !== "lazy" && loading !== "defer" && loading !== "manual") throw new Error("Invalid initial loading mode.");
	const url = JSON.parse(root.dataset.interactUrl ?? "{}");
	if (!urlFields(url)) throw new Error("Invalid initial URL metadata.");
	const uploads = JSON.parse(root.dataset.interactUploads ?? "{}");
	if (!uploadMetadata(uploads)) throw new Error("Invalid initial upload metadata.");
	const initial = JSON.parse(root.dataset.interactState ?? "{}");
	const fields = JSON.parse(root.dataset.interactWritable ?? "{}");
	if (!state(initial) || !writable(fields) || (loading === void 0 ? !urlState(initial, url) : Object.keys(initial).length > 0 || Object.keys(fields).length > 0 || Object.keys(uploads).length > 0 || Object.keys(errors).length > 0)) throw new Error("Invalid initial island state.");
	const id = root.dataset.interactId ?? "";
	const snapshot = root.dataset.interactSnapshot ?? "";
	if (!id || !snapshot) throw new Error("Missing island identity.");
	const endpoint = new URL(root.dataset.interactEndpoint ?? "", window.location.href);
	if (endpoint.origin !== window.location.origin) throw new Error("Island endpoints must be same-origin.");
	return {
		listeners,
		...realtimeMetadata(realtime) ? { realtime } : {},
		...loading === void 0 ? {} : { loading },
		uploads,
		url,
		id,
		snapshot,
		state: initial,
		writable: fields,
		errors,
		endpoint: endpoint.href,
		csrf: root.dataset.interactCsrf ?? ""
	};
}

// resources/ts/streaming/response.ts
/** Read a finite action response, retaining the request queue until exactly one terminal frame. */
async function readStream(result, id, receive, acceptedStatus, diagnostics = new DiagnosticRequest(id)) {
	if (result.status !== 200 || !result.body) throw requestError("invalid_response", result.status);
	const reader = result.body.getReader();
	let terminal;
	let terminalStatus;
	const decoder = new SseDecoder((event, data) => {
		if (event !== "interact" || terminal) throw requestError("invalid_response", 200);
		const message = JSON.parse(data);
		if (!record(message) || message.version !== 1 || message.id !== id) throw requestError("invalid_response", 200);
		if (message.type === "diagnostic" && diagnosticOutput(message.diagnostics)) {
			diagnostics.show(message.diagnostics);
			return;
		}
		if (streamMessage(message)) {
			receive(message);
			return;
		}
		if (message.type === "result" && (message.status === 200 || message.status === 422) && responseMatches(message.payload, id, message.status)) {
			terminal = message.payload;
			if (terminal.diagnostics) diagnostics.show(terminal.diagnostics);
			terminalStatus = message.status;
		} else if (message.type === "failure" && typeof message.status === "number" && Number.isInteger(message.status) && message.status >= 400 && message.status <= 599 && failureEnvelope(message.payload)) {
			terminal = failurePayload(message.payload, message.status);
			if (terminal.failure.code !== "invalid_response" && message.payload.diagnostics) diagnostics.show(message.payload.diagnostics);
		} else throw requestError("invalid_response", 200);
	});
	try {
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) break;
			decoder.push(chunk.value);
		}
		decoder.finish();
		if (terminal instanceof IslandRequestError) throw terminal;
		if (!terminal) throw requestError("invalid_response", 200);
		if (terminalStatus !== void 0) acceptedStatus?.(terminalStatus);
		return terminal;
	} catch (cause) {
		await reader.cancel().catch(() => {});
		if (cause instanceof IslandRequestError) throw cause;
		throw requestError("invalid_response", 200, cause);
	} finally {
		reader.releaseLock();
	}
}

// resources/ts/transport/request.ts
/**
* Send one same-origin JSON request with CSRF protection and no automatic retry.
*
* Redirects are detected without following them or treating login documents as island markup.
*/
async function postUpdate(metadata, payload, signal, fetcher) {
	try {
		return await fetcher(metadata.endpoint, {
			method: "POST",
			credentials: "same-origin",
			redirect: "manual",
			cache: "no-store",
			signal,
			headers: {
				Interact: "true",
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				"X-CSRF-Token": metadata.csrf
			},
			body: JSON.stringify(payload)
		});
	} catch (cause) {
		throw requestError("network_error", null, cause);
	}
}
/**
* Validate a response before allowing its state or markup into the runtime.
*
* HTTP 422 is renderable validation feedback; other failed responses reject.
*
* @throws Error For a failed status, unexpected content type, or invalid identity/envelope.
*/
async function readResponse(result, id, receive, terminal) {
	if (result.type === "opaqueredirect" || result.status >= 300 && result.status < 400) throw requestError("unexpected_redirect", result.status || null);
	const diagnostics = new DiagnosticRequest(id);
	if (!result.ok && result.status !== 422) throw await readFailure(result, diagnostics);
	if (result.headers.get("content-type")?.includes("text/event-stream")) {
		if (!receive) throw requestError("invalid_response", result.status);
		return readStream(result, id, receive, terminal, diagnostics);
	}
	if (!result.headers.get("content-type")?.includes("application/json")) throw requestError("invalid_response", result.status);
	let payload;
	try {
		payload = await result.json();
	} catch (cause) {
		throw requestError("invalid_response", result.status, cause);
	}
	if (!responseMatches(payload, id, result.status)) throw requestError("invalid_response", result.status);
	if (payload.diagnostics) diagnostics.show(payload.diagnostics);
	return payload;
}

// resources/ts/client.ts
/**
* Coordinates browser drafts and server renders for one interactive island.
*
* Bindings own native controls, the queue owns request order, and transport validates
* server envelopes. This coordinator reconciles accepted state with newer local edits
* and exposes the reactive bridge used by Alpine's `$server` magic.
*/
var IslandClient = class {
	root;
	patch;
	reactive;
	fetcher;
	uploader;
	effects;
	defaults;
	/** @internal Parent/child lifecycle integration, installed with the Alpine plugin. */
	composition;
	parentTicket;
	bridge;
	streams;
	metadata;
	controls;
	queue;
	requests;
	lifetime = new AbortController();
	disposePagination;
	snapshot;
	mounted;
	initializing;
	trigger;
	baseline;
	writable;
	disposed = false;
	leaving = false;
	activity;
	poller;
	realtime;
	actionEvents;
	uploads;
	url;
	urlTarget;
	/** Connect subscription ownership to this installation's shared provider connections. */
	attachRealtime(coordinator) {
		this.realtime = new RealtimeIsland(this.root, this.bridge, coordinator, () => !this.urlTarget && !this.leaving && !navigation(window)?.activity?.store.pending && this.canPoll(this.root));
		this.realtime.update(this.metadata.realtime, this.metadata.csrf);
	}
	/** Recheck background refresh eligibility from the installation's Alpine effect. */
	flushRealtime() {
		this.realtime?.flush();
	}
	/** @internal Read loading status without exposing initialization controls on the public bridge. */
	isMounted() {
		return this.mounted;
	}
	/** @internal Check explicit writable ownership before connecting a model source or target. */
	canModel(path) {
		const separator = path.indexOf(".");
		const owner = separator < 0 ? path : path.slice(0, separator);
		return (this.writable[path] ?? this.writable[owner]) !== void 0;
	}
	/** @internal Read the last accepted value for cross-island draft reconciliation. */
	modelBaseline(path) {
		return read(this.baseline, path);
	}
	/** @internal Capture bound controls synchronously before an owning parent's submission. */
	captureModels() {
		this.controls.captureAll();
		this.composition?.capture();
	}
	/** @internal Refresh native controls after a shared draft changes. */
	refreshModels() {
		this.controls.refresh();
	}
	/** @internal Retain the latest capability until a child request accepts that exact ticket. */
	receiveParentInputs(ticket) {
		if (this.disposed || this.leaving) return;
		this.parentTicket = ticket;
		if (this.mounted && !this.bridge.paused) this.bridge.sync();
	}
	/** @internal Route malformed relationships through ordinary client feedback. */
	compositionFailed(cause) {
		this.failed(requestError("client_error", null, cause));
	}
	/** Refresh request context after a compatible layout region survives a page visit. */
	refreshContext(incoming) {
		this.metadata.csrf = incoming.dataset.interactCsrf ?? "";
		this.root.dataset.interactCsrf = this.metadata.csrf;
		this.realtime?.refreshContext(this.metadata.csrf);
	}
	/**
	* Initialize the bridge and request-scoped collaborators from PHP-rendered metadata.
	*
	* @param root The DOM root owned by this island.
	* @param patch A morph operation that preserves the root and independently owned children.
	* @param reactive The reactivity wrapper provided by the application's Alpine instance.
	* @param fetcher The replaceable HTTP boundary, defaulting to native fetch.
	*/
	constructor(root, patch, reactive, fetcher = (url, init) => fetch(url, init), uploader = postUpload, effects = new BrowserEffects(), defaults = defaultTiming) {
		this.root = root;
		this.patch = patch;
		this.reactive = reactive;
		this.fetcher = fetcher;
		this.uploader = uploader;
		this.effects = effects;
		this.defaults = defaults;
		this.streams = new StreamReceiver(root, () => !this.disposed && !this.leaving);
		this.requests = new RequestActivity(reactive, defaults.loadingDelay);
		this.activity = reactive({ paused: false });
		const activity = this.activity;
		this.metadata = readMetadata(root);
		this.snapshot = this.metadata.snapshot;
		this.mounted = this.metadata.loading === void 0;
		this.baseline = clone(this.metadata.state);
		this.writable = this.metadata.writable;
		this.uploads = this.createUploads(this.metadata.uploads);
		const dirty = () => this.uploads.pending() || this.uploads.blocked() || !equal(this.bridge.state, this.baseline);
		this.bridge = reactive({
			realtime: {
				status: "disabled",
				stale: false,
				error: null
			},
			uploads: this.uploads.fields,
			state: this.metadata.state,
			busy: false,
			pending: (selector, ...args) => this.requests.pending(selector, ...args),
			loading: (selector, ...args) => this.requests.loading(selector, ...args),
			errors: this.metadata.errors,
			error: null,
			get paused() {
				return activity.paused;
			},
			exportDraft: () => JSON.stringify(changedWritable(this.bridge.state, {}, this.writable), null, 2),
			get dirty() {
				return dirty();
			},
			receiveStream: (message) => this.streams.receive(message),
			sync: () => this.request(null, []),
			call: (action, ...args) => this.request(action, args)
		});
		this.queue = new RequestQueue((invocation, lifecycle) => this.execute(invocation, lifecycle), (error) => this.failed(error), (requests) => this.requests.update(requests), (error) => error instanceof IslandRequestError && error.failure.code === "cancelled");
		this.controls = new Controls(root, this.bridge, () => this.writable, (cause) => this.failed(requestError("client_error", null, cause)), (control, binding) => this.uploads.bind(control, binding));
		this.url = Object.keys(this.metadata.url).length ? pageUrl(window).register(this.metadata.url, this.mounted ? this.baseline : void 0, (target) => this.restoreUrl(target), (cause) => this.failed(requestError("client_error", null, cause)), root) : void 0;
		this.disposePagination = paginationLinks(root, () => this.writable, (changes) => {
			this.controls.captureAll();
			this.controls.clearPending();
			this.bridge.state = mergeChanges(this.bridge.state, changes);
			this.controls.refresh();
			this.bridge.sync();
		}, (cause) => this.failed(requestError("client_error", null, cause)));
		if (this.metadata.loading !== void 0) this.trigger = new LoadTrigger(root, this.metadata.loading, () => this.request(null, []));
		if (this.mounted) this.listenForEvents();
	}
	/**
	* Build transfer handles from declarations available only after a real mount.
	*/
	createUploads(metadata) {
		return new UploadFields(metadata, this.reactive, (job) => this.request(null, [], job), (element) => ownsIslandElement(this.root, element));
	}
	/**
	* Register a native model for the lifetime managed by its Alpine directive.
	*/
	bindModel(control, binding) {
		if (!this.mounted) throw new Error("Models require a loaded island.");
		if (control instanceof HTMLInputElement && control.type === "file") return this.uploads.bind(control, binding);
		return this.controls.bindModel(control, binding);
	}
	/** Bind a native name through the same ownership, draft, and upload workflows. */
	bindNamedModel(control, modifiers, debounce, prefix) {
		if (!this.mounted) throw new Error("Models require a loaded island.");
		return this.controls.bindNamedModel(control, modifiers, debounce, prefix);
	}
	/**
	* Bind native names to an array draft without changing submission behavior.
	*/
	bindForm(form, binding, prefix) {
		if (!this.mounted) throw new Error("Models require a loaded island.");
		return this.controls.bindForm(form, binding, prefix);
	}
	/**
	* Connect an application-owned Alpine value to the existing model coordinator.
	*/
	bindCustomModel(element, binding, source) {
		if (!this.mounted) throw new Error("Models require a loaded island.");
		return this.controls.bindCustomModel(element, binding, source);
	}
	/**
	* Capture an observed custom value using the same failure feedback as native edits.
	*/
	customChanged(element) {
		this.controls.customChanged(element);
	}
	/**
	* Register a scoped submission expression without exposing scheduling services.
	*/
	bindSubmit(form, attribute, expression, evaluate) {
		return this.controls.bindSubmit(form, attribute, expression, evaluate);
	}
	/**
	* Register one managed polling declaration within this island's ownership boundary.
	*/
	bindPoll(element, binding, evaluate) {
		if (!this.mounted) throw new Error("Polling requires a loaded island.");
		if (this.poller) throw new Error("Use one x-interact:poll declaration per island.");
		const poller = new Poller(element, binding, () => this.canPoll(element), evaluate, (cause) => this.failed(requestError("client_error", null, cause)));
		this.poller = poller;
		return () => {
			poller.dispose();
			if (this.poller === poller) this.poller = void 0;
		};
	}
	/**
	* Dispose owned bindings and unsent work, and abort the browser's active fetch.
	*
	* Aborting fetch does not establish whether the server executed an action.
	*/
	dispose() {
		this.actionEvents?.dispose();
		this.composition?.dispose();
		this.disposed = true;
		this.streams.dispose();
		this.realtime?.dispose();
		this.lifetime.abort();
		this.disposePagination();
		this.trigger?.dispose();
		this.poller?.dispose();
		this.uploads.dispose();
		this.controls.dispose();
		this.queue.dispose();
		this.requests.dispose();
		this.url?.dispose();
	}
	/**
	* Preserve explicit edits and feedback before allowing a background expression to run.
	*/
	canPoll(element) {
		if (this.disposed || !element.isConnected || !ownsIslandElement(this.root, element) || this.bridge.paused || this.bridge.pending() || this.controls.hasPending() || Object.values(this.bridge.errors).some((messages) => messages.length > 0)) return false;
		this.controls.captureAll();
		return !this.bridge.dirty;
	}
	/**
	* Settle application calls without requiring error callbacks in ordinary templates.
	*
	* The queue publishes failures before this result settles. Detached islands report
	* cancellation only to their callers, without resurrecting removed UI feedback.
	*/
	request(action, args, upload, event) {
		if (this.mounted) return this.sendRequest(action, args, upload, event);
		if (action !== null || args.length || upload !== void 0) {
			const error = requestError("client_error", null);
			if (!this.disposed) this.failed(error);
			return Promise.resolve({
				ok: false,
				error: error.failure
			});
		}
		if (this.initializing) return this.initializing;
		this.trigger?.dispose();
		this.initializing = this.sendRequest(null, []).finally(() => {
			this.initializing = void 0;
		});
		return this.initializing;
	}
	/**
	* Route a synchronization or action through the request queue and settled feedback.
	*/
	async sendRequest(action, args, upload, event) {
		const navigationEpoch = navigation(window)?.epoch();
		try {
			if (this.leaving) return {
				ok: false,
				error: requestError("cancelled", null).failure
			};
			if (this.bridge.paused && this.bridge.error?.recovery !== "retry") throw new IslandRequestError(this.bridge.error ?? requestError("client_error", null).failure);
			if (this.mounted && this.urlTarget && !upload) await this.enqueueTask({
				action: null,
				args: [],
				urlRestore: this.urlTarget,
				urlEpoch: this.urlTarget.epoch
			});
			await this.enqueue(action, args, upload, navigationEpoch, event);
			if (!this.disposed) return { ok: true };
		} catch (cause) {
			if (this.leaving) return {
				ok: false,
				error: requestError("cancelled", null).failure
			};
			if (!this.disposed) return {
				ok: false,
				error: (cause instanceof IslandRequestError ? cause : requestError("client_error", null, cause)).failure
			};
		}
		return {
			ok: false,
			error: requestError("cancelled", null).failure
		};
	}
	/**
	* Flush scheduled debounce timers before routing all bridge calls through one queue.
	*/
	enqueue(action, args, upload, navigationEpoch, event) {
		this.controls.clearPending();
		if (this.disposed) return Promise.reject(/* @__PURE__ */ new Error("Island was removed."));
		if (this.bridge.paused && this.bridge.error?.recovery !== "retry") return Promise.reject(new IslandRequestError(this.bridge.error ?? requestError("client_error", null).failure));
		try {
			args = copyArguments(args);
			this.controls.captureAll();
			this.composition?.capture();
			if (!upload) this.uploads.captureAll();
			this.composition?.flush(this.bridge.state);
		} catch (cause) {
			const error = requestError("client_error", null, cause);
			this.failed(error);
			return Promise.reject(error);
		}
		this.bridge.error = null;
		this.activity.paused = false;
		return this.enqueueTask({
			...navigationEpoch === void 0 ? {} : { navigationEpoch },
			...this.url ? { urlEpoch: this.url.epoch() } : {},
			action,
			args,
			...event === void 0 ? {} : { event },
			...upload ? { upload } : { uploadRevision: this.uploads.revision }
		});
	}
	/**
	* Submit the current draft and apply a verified response while the island still exists.
	*/
	async execute(invocation, lifecycle) {
		const realtimeGeneration = this.realtime?.begin();
		const upload = invocation.upload;
		if (upload ? !this.uploads.start(upload) : !invocation.urlRestore && (this.uploads.blocked() || invocation.uploadRevision !== this.uploads.revision)) throw requestError("cancelled", null);
		if (upload?.kind === "stage") {
			const maximum = this.uploads.maximum(upload.field);
			const full = this.uploads.full(upload.field);
			let message;
			if (full) message = "Remove an attachment before adding another file.";
			else if (maximum !== void 0 && upload.file.size > maximum) message = `Choose a file no larger than ${displaySize(maximum)}.`;
			if (message !== void 0) {
				this.bridge.errors = {
					...this.bridge.errors,
					[upload.field]: [message]
				};
				throw new IslandRequestError({
					...requestError(full ? "invalid_request" : "upload_too_large", null).failure,
					message
				});
			}
		}
		const page = navigation(window);
		const pageEpoch = invocation.navigationEpoch ?? page?.epoch();
		page?.invalidate();
		this.bridge.busy = true;
		this.root.setAttribute("aria-busy", "true");
		try {
			const restoration = invocation.urlRestore;
			const parentTicket = this.parentTicket;
			const sent = restoration ? mergeChanges(this.baseline, restoration.values) : clone(this.bridge.state);
			this.composition?.begin(invocation.action, sent);
			const payload = {
				version: 1,
				...!this.mounted ? { initialize: true } : {},
				snapshot: this.snapshot,
				updates: restoration ? restoration.values : {
					...changedWritable(sent, this.baseline, this.writable),
					...parentTicket && this.mounted ? this.composition?.updates() : {}
				},
				...parentTicket ? { parentInputs: parentTicket } : {},
				...window.location.search ? { pageQuery: window.location.search } : {},
				...restoration ? { urlRestore: true } : {},
				action: invocation.action,
				args: invocation.args,
				...invocation.event === void 0 ? {} : { event: invocation.event },
				...upload ? { upload: {
					kind: upload.kind,
					field: upload.field,
					...upload.kind === "remove" && upload.id !== void 0 ? { id: upload.id } : {}
				} } : {}
			};
			lifecycle?.sending(upload?.kind === "stage" ? "xhr" : "fetch");
			const result = upload?.kind === "stage" ? await this.uploader(this.metadata.endpoint, this.metadata.csrf, payload, upload.file, upload.signal, (value) => this.uploads.progress(upload, value)) : await postUpdate(this.metadata, payload, this.lifetime.signal, this.fetcher);
			if (upload?.kind === "stage" && upload.signal.aborted) throw requestError("cancelled", null);
			if (this.disposed) {
				lifecycle?.result("cancelled");
				return;
			}
			lifecycle?.response(result.status);
			if (this.disposed) {
				lifecycle?.result("cancelled");
				return;
			}
			const streaming = result.headers.get("content-type")?.includes("text/event-stream");
			if (streaming && (invocation.action === null || invocation.upload || invocation.urlRestore)) throw requestError("invalid_response", result.status);
			let acceptedStatus = result.status;
			const accepted = await readResponse(result, this.metadata.id, (message) => {
				if (!page || pageEpoch === page.epoch()) this.bridge.receiveStream(message);
			}, (status) => {
				acceptedStatus = status;
			});
			if (this.disposed || streaming && page && pageEpoch !== page.epoch()) {
				lifecycle?.result(this.disposed ? "cancelled" : "ignored");
				return;
			}
			lifecycle?.validated(acceptedStatus);
			if ("redirect" in accepted) {
				if (invocation.action === null || invocation.upload || invocation.urlRestore) throw requestError("invalid_response", result.status);
				if (page && pageEpoch !== page.epoch()) {
					lifecycle?.result("ignored");
					return;
				}
				lifecycle?.result("redirect");
				if (accepted.redirect.navigate) {
					const visit = await enhancedRedirect(accepted.redirect, () => this.effects.navigate(accepted.redirect));
					if (visit === "cancelled" || visit === "enhanced" && !this.disposed) {
						lifecycle?.result("ignored");
						return;
					}
				} else this.effects.navigate(accepted.redirect);
				this.leaving = true;
				this.realtime?.dispose();
				this.actionEvents?.dispose();
				this.controls.clearPending();
				this.poller?.dispose();
				this.queue.dispose();
				return;
			}
			if (accepted.download && (invocation.action === null || invocation.upload || invocation.urlRestore)) throw requestError("invalid_response", result.status);
			if (!sameFields(accepted.url ?? {}, this.metadata.url)) throw requestError("invalid_response", result.status);
			if (accepted.html === null && (!this.mounted || invocation.action === null)) throw requestError("invalid_response", result.status);
			let replacement;
			if (accepted.html !== null) try {
				replacement = readRoot(accepted.html, this.metadata.id);
			} catch (cause) {
				throw requestError("invalid_response", result.status, cause);
			}
			try {
				const mounting = !this.mounted;
				this.apply(accepted, sent, replacement, upload, invocation);
				if (accepted.realtime) this.metadata.realtime = accepted.realtime;
				else delete this.metadata.realtime;
				this.realtime?.update(accepted.realtime, this.metadata.csrf);
				this.realtime?.accepted(accepted.html !== null, realtimeGeneration);
				if (this.parentTicket === parentTicket) this.parentTicket = void 0;
				else if (mounting && this.parentTicket && !this.bridge.paused) this.bridge.sync();
				lifecycle?.applied(accepted.html !== null);
			} catch (cause) {
				throw requestError("client_error", result.status, cause);
			}
		} catch (cause) {
			if (cause instanceof IslandRequestError) throw cause;
			throw requestError("client_error", null, cause);
		} finally {
			this.bridge.busy = false;
			this.root.removeAttribute("aria-busy");
		}
	}
	/**
	* Morph accepted markup, restore newer drafts and selection, then dispatch response effects.
	*/
	apply(payload, sent, replacement, upload, invocation) {
		this.controls.captureCustom();
		this.composition?.capture();
		const newer = {
			...newerWritable(this.bridge.state, sent, payload.state, this.writable),
			...this.composition?.preserve(payload.state)
		};
		if (this.urlTarget && invocation?.urlRestore?.epoch !== this.url?.epoch()) Object.assign(newer, this.urlTarget.values);
		const restoreSelection = preserveSelection(this.root);
		const previous = {
			state: this.bridge.state,
			mounted: this.mounted,
			uploads: this.uploads,
			errors: this.bridge.errors,
			snapshot: this.snapshot,
			baseline: this.baseline,
			writable: this.writable
		};
		try {
			if (replacement) this.controls.beforeMorph();
			if (!this.mounted) {
				this.mounted = true;
				this.writable = payload.writable;
				this.bridge.state = payload.state;
				this.bridge.errors = payload.errors;
				this.uploads = this.createUploads(payload.uploads ?? {});
				this.bridge.uploads = this.uploads.fields;
			}
			if (replacement) this.patch(this.root, replacement);
			this.snapshot = payload.snapshot;
			this.baseline = clone(payload.state);
			this.writable = payload.writable;
			this.bridge.state = mergeChanges(payload.state, newer);
			this.bridge.errors = payload.errors;
			this.uploads.accept(payload.uploads ?? {}, upload);
			this.controls.refresh();
			if (!replacement) {
				this.root.dataset.interactSnapshot = payload.snapshot;
				this.root.dataset.interactState = JSON.stringify(payload.state);
				this.root.dataset.interactWritable = JSON.stringify(payload.writable);
				if (payload.uploads) this.root.dataset.interactUploads = JSON.stringify(payload.uploads);
			}
			restoreSelection();
		} catch (cause) {
			if (!previous.mounted) {
				this.uploads.dispose();
				this.uploads = previous.uploads;
				this.bridge.uploads = this.uploads.fields;
			}
			this.mounted = previous.mounted;
			this.bridge.state = previous.state;
			this.bridge.errors = previous.errors;
			this.snapshot = previous.snapshot;
			this.baseline = previous.baseline;
			this.writable = previous.writable;
			this.controls.refresh();
			throw cause;
		}
		if (invocation?.urlRestore && invocation.urlRestore.epoch === this.url?.epoch()) this.urlTarget = void 0;
		this.url?.accept(payload.state, invocation?.urlEpoch ?? 0, invocation?.urlRestore !== void 0);
		this.metadata.listeners = payload.listeners ?? {};
		this.root.dataset.interactListeners = JSON.stringify(this.metadata.listeners);
		if (!previous.mounted) {
			previous.uploads.dispose();
			this.listenForEvents();
		} else this.actionEvents?.update(this.metadata.listeners);
		if (!previous.mounted && this.urlTarget) {
			const target = this.urlTarget;
			this.urlTarget = void 0;
			this.restoreUrl(target);
		}
		this.composition?.accepted(replacement);
		if (payload.download) this.effects.download(payload.download);
		for (const effect of payload.events) this.root.dispatchEvent(new CustomEvent(effect.name, {
			detail: effect.detail,
			bubbles: true
		}));
	}
	/** Register accepted declarations once the island has an initialized action capability. */
	listenForEvents() {
		this.actionEvents = new ActionEvents(this.metadata.listeners, (action, event, detail) => this.request(action, [detail], void 0, event), (cause) => this.failed(requestError("client_error", null, cause)));
	}
	/**
	* Restore one complete URL selection without capturing or discarding unrelated drafts.
	*/
	restoreUrl(target) {
		if (this.disposed || this.leaving) return;
		if (!this.mounted) {
			this.urlTarget = target;
			return;
		}
		this.controls.captureAll();
		if (Object.entries(target.values).every(([key, value]) => equal(value, read(this.bridge.state, key)) && equal(value, read(this.baseline, key))) && !this.bridge.pending()) return;
		this.controls.clearPending();
		this.urlTarget = target;
		this.bridge.state = mergeChanges(this.bridge.state, target.values);
		this.controls.refresh();
		if (this.bridge.paused && this.bridge.error?.recovery !== "retry") return;
		this.bridge.error = null;
		this.activity.paused = false;
		this.enqueueTask({
			action: null,
			args: [],
			urlRestore: target,
			urlEpoch: target.epoch
		}).catch(() => {});
	}
	/** Attach observations only when the queue accepts a distinct task. */
	enqueueTask(invocation) {
		return this.queue.enqueue(invocation, () => {
			const kind = !this.mounted ? "initialize" : invocation.upload ? invocation.upload.kind === "stage" ? "upload-stage" : "upload-remove" : invocation.urlRestore ? "restore" : invocation.action === null ? "sync" : "action";
			return new RequestLifecycle(this.root, this.metadata.id, kind, invocation.action);
		});
	}
	/**
	* Publish a request failure through reactive feedback and a native browser event.
	*/
	failed(error) {
		this.controls.clearPending();
		this.activity.paused = true;
		const failure = error instanceof IslandRequestError ? error.failure : requestError("client_error", null, error).failure;
		this.bridge.error = failure;
		if (this.disposed || !this.root.isConnected) return;
		if (this.root.dispatchEvent(new CustomEvent("interact:error", {
			detail: { ...failure },
			bubbles: true,
			cancelable: true
		})) && !this.disposed) presentExpiry(this.root, failure, this.effects);
	}
};

// resources/ts/composition/protocol.ts
/** Validate runtime-owned relationship metadata before connecting any reactive state. */
function relation(value) {
	if (!record(value) || typeof value.parentId !== "string" || !value.parentId || !record(value.models)) return false;
	return Object.entries(value.models).every(([name, binding]) => {
		if (!record(binding) || typeof binding.path !== "string" || typeof binding.timing !== "string" || ![
			"defer",
			"live",
			"change",
			"blur"
		].includes(binding.timing) || binding.delay !== void 0 && (typeof binding.delay !== "number" || !Number.isInteger(binding.delay) || binding.delay < 0 || binding.delay > 6e4) || binding.delay === void 0 && binding.timing !== "live") return false;
		return path(name).length === 1 && path(binding.path).length > 0;
	});
}

// resources/ts/composition/child-binding.ts
/**
* Mirrors explicitly bound values between a child and its direct parent's draft.
*
* Accepted responses use each client's existing draft reconciliation. Local copies
* remain independent JSON values; source tracking prevents propagation from becoming
* another input event, and timing belongs to the parent binding.
*/
var ChildBinding = class {
	parent;
	child;
	relation;
	previous = /* @__PURE__ */ new Map();
	timers = /* @__PURE__ */ new Map();
	ready = false;
	stopped = false;
	reconciling = false;
	parentEpoch = 0;
	childEpoch = 0;
	lifetime = new AbortController();
	constructor(parent, child, relation) {
		this.parent = parent;
		this.child = child;
		this.relation = relation;
		child.root.addEventListener("focusout", (event) => {
			if (event.relatedTarget instanceof Node && child.root.contains(event.relatedTarget)) return;
			if (Object.values(relation.models).some((binding) => binding.timing === "blur")) this.synchronize();
		}, { signal: this.lifetime.signal });
	}
	/** Observe only declared model values; unrelated child state never travels upward. */
	reconcile() {
		if (this.stopped || this.reconciling) return;
		this.reconciling = true;
		let initializeDraft = false;
		try {
			if (!this.child.isMounted()) {
				for (const [name, binding] of Object.entries(this.relation.models)) {
					const value = read(this.parent.bridge.state, binding.path);
					if (value === void 0) throw new Error("Missing parent model value.");
					if (!this.previous.has(name)) this.remember(name, value, value);
				}
				return;
			}
			for (const [name, binding] of Object.entries(this.relation.models)) {
				if (!this.parent.canModel(binding.path) || !this.child.canModel(name)) throw new Error("Model bindings require writable declarations.");
				const parent = read(this.parent.bridge.state, binding.path);
				const child = this.child.bridge.state[name];
				if (parent === void 0 || child === void 0) throw new Error("Missing bound model value.");
				const previous = this.previous.get(name);
				if (previous !== void 0 && !equal(parent, previous.parent) || !previous && !equal(parent, this.parent.modelBaseline(binding.path))) {
					clearTimeout(this.timers.get(name)?.timer);
					this.timers.delete(name);
					if (!this.ready) initializeDraft = true;
					this.remember(name, parent, parent);
					write(this.child.bridge.state, name, this.copy(parent));
					this.child.refreshModels();
				} else if (!previous || !equal(child, previous.child)) {
					this.remember(name, child, child);
					write(this.parent.bridge.state, binding.path, this.copy(child));
					this.parent.refreshModels();
					if (this.ready && !equal(parent, child)) this.schedule(name, child);
				}
			}
			this.ready = true;
			if (initializeDraft && !this.child.bridge.paused) this.child.bridge.sync();
		} finally {
			this.reconciling = false;
		}
	}
	/** Flush unsent child control values before the parent's action captures its draft. */
	capture() {
		if (this.stopped || !this.child.isMounted()) return;
		this.child.captureModels();
		this.reconcile();
	}
	/** A parent acceptance refreshes changed PHP input views without remounting the child. */
	accepted(ticket) {
		this.reconcile();
		if (ticket !== void 0) {
			this.child.receiveParentInputs(ticket);
			return;
		}
		if (!this.child.isMounted() || this.child.bridge.paused) return;
		if (Object.keys(this.relation.models).some((name) => !equal(this.child.bridge.state[name], this.child.modelBaseline(name)))) this.child.bridge.sync();
	}
	/** Return bound-path overrides for later accepted results, including resets equal to the sent draft. */
	preserve(client, incoming, epoch) {
		const changes = {};
		for (const [name, binding] of Object.entries(this.relation.models)) {
			if (client === this.child && epoch < this.parentEpoch) {
				const value = read(this.parent.bridge.state, binding.path);
				if (value !== void 0 && !equal(value, read(incoming, name))) changes[name] = this.copy(value);
			}
			if (client === this.parent && epoch < this.childEpoch) {
				const value = this.child.bridge.state[name];
				if (value !== void 0 && !equal(value, read(incoming, binding.path))) changes[binding.path] = this.copy(value);
			}
		}
		return changes;
	}
	/** Record meaningful accepted writes; an unrelated background refresh does not supersede an action. */
	received(client, epoch, action, sent) {
		if (client === this.parent) {
			const changed = Object.values(this.relation.models).some((binding) => !equal(read(sent, binding.path), read(client.bridge.state, binding.path)));
			if (action !== null || changed) this.parentEpoch = Math.max(this.parentEpoch, epoch);
		}
		if (client === this.child) {
			const changed = Object.keys(this.relation.models).some((name) => !equal(sent[name], client.bridge.state[name]));
			if (action !== null || changed) this.childEpoch = Math.max(this.childEpoch, epoch);
			this.reconcile();
			if (epoch < this.parentEpoch) this.accepted();
		}
	}
	/** Include every bound value when an older parent ticket accompanies a newer local draft. */
	updates() {
		const values = {};
		for (const name of Object.keys(this.relation.models)) {
			const value = this.child.bridge.state[name];
			if (value !== void 0) values[name] = this.copy(value);
		}
		return values;
	}
	/** Cancel only debounced values included in the parent's actual request snapshot. */
	flush(sent) {
		for (const [name, pending] of this.timers) {
			const binding = this.relation.models[name];
			if (binding && equal(read(sent, binding.path), pending.value)) {
				clearTimeout(pending.timer);
				this.timers.delete(name);
			}
		}
	}
	/** Release focus listeners and unsent synchronization when either island disappears. */
	dispose() {
		this.stopped = true;
		this.lifetime.abort();
		for (const { timer } of this.timers.values()) clearTimeout(timer);
		this.timers.clear();
	}
	schedule(name, value) {
		const binding = this.relation.models[name];
		if (!binding || this.parent.bridge.paused) return;
		if (binding.timing === "change") this.synchronize();
		if (binding.timing === "live") {
			clearTimeout(this.timers.get(name)?.timer);
			this.timers.set(name, {
				value: this.copy(value),
				timer: setTimeout(() => {
					this.timers.delete(name);
					this.synchronize();
				}, binding.delay ?? this.parent.defaults.debounce)
			});
		}
	}
	synchronize() {
		if (!this.stopped && !this.parent.bridge.paused) this.parent.bridge.sync();
	}
	remember(name, parent, child) {
		this.previous.set(name, {
			parent: this.copy(parent),
			child: this.copy(child)
		});
	}
	copy(value) {
		return clone({ value }).value ?? null;
	}
};

// resources/ts/composition/relationships.ts
/**
* Owns the active parent/child connections for one Alpine installation.
*
* Connections follow actual direct DOM ownership and are released with their clients.
* Signed input tickets are consumed only after a parent response has been accepted;
* metadata never grants browser write access to props.
*/
var Relationships = class {
	Alpine;
	resolve;
	links = /* @__PURE__ */ new Set();
	cleanups = /* @__PURE__ */ new WeakMap();
	clock = 0;
	constructor(Alpine, resolve) {
		this.Alpine = Alpine;
		this.resolve = resolve;
	}
	/** Attach lifecycle hooks before child directives initialize, deferring effects past parent morphs. */
	register(client) {
		let cleanup;
		let disposed = false;
		let epoch = 0;
		let action = null;
		let sent = {};
		const flush = (values) => {
			for (const link of this.links) if (link.parent === client) link.flush(values);
		};
		client.composition = {
			flush,
			begin: (invocation, values) => {
				epoch = ++this.clock;
				action = invocation;
				sent = values;
				flush(sent);
			},
			preserve: (incoming) => {
				const values = {};
				for (const link of this.links) {
					if (link.parent !== client && link.child !== client) continue;
					Object.assign(values, link.preserve(client, incoming, epoch));
				}
				return values;
			},
			capture: () => {
				for (const link of this.links) if (link.parent === client) link.capture();
			},
			updates: () => {
				let values = {};
				for (const link of this.links) if (link.child === client) values = link.updates();
				return values;
			},
			accepted: (replacement) => {
				for (const link of this.links) link.received(client, epoch, action, sent);
				for (const link of this.links) if (link.child === client) link.reconcile();
				let inputs;
				for (const link of this.links) if (link.parent === client) {
					if (replacement) inputs ??= this.inputs(client, replacement);
					link.accepted(inputs?.get(link.child));
				}
			},
			dispose: () => {
				disposed = true;
				cleanup?.();
				for (const link of this.links) if (link.parent === client || link.child === client) this.cleanups.get(link)?.();
			}
		};
		queueMicrotask(() => {
			if (disposed) return;
			try {
				cleanup = this.connect(client);
			} catch (cause) {
				client.compositionFailed(cause);
			}
		});
	}
	connect(child) {
		const raw = child.root.dataset.interactRelation;
		if (raw === void 0) return;
		const value = JSON.parse(raw);
		if (!relation(value)) throw new Error("Invalid child relationship.");
		const root = child.root.parentElement?.closest("[data-interact-id]");
		const parent = root ? this.resolve(root) : void 0;
		if (!parent || parent.root.dataset.interactId !== value.parentId || parent.root.dataset.interactEndpoint !== child.root.dataset.interactEndpoint) throw new Error("Invalid direct parent.");
		const link = new ChildBinding(parent, child, value);
		this.links.add(link);
		const runner = this.Alpine.effect(() => {
			try {
				link.reconcile();
			} catch (cause) {
				child.compositionFailed(cause);
			}
		});
		const cleanup = () => {
			this.Alpine.release(runner);
			link.dispose();
			this.links.delete(link);
			this.cleanups.delete(link);
		};
		this.cleanups.set(link, cleanup);
		return cleanup;
	}
	inputs(parent, replacement) {
		const inputs = /* @__PURE__ */ new Map();
		const markers = replacement.querySelectorAll("[data-interact-parent-inputs]");
		if (!markers.length) return inputs;
		const children = /* @__PURE__ */ new Map();
		for (const root of parent.root.querySelectorAll("[data-interact-id]")) {
			const id = root.dataset.interactId;
			if (id !== void 0 && !children.has(id)) children.set(id, root);
		}
		for (const marker of markers) {
			if (marker.parentElement?.closest("[data-interact-id]") !== replacement) continue;
			const id = marker.dataset.interactPreserve;
			const ticket = marker.dataset.interactParentInputs;
			const root = id === void 0 ? void 0 : children.get(id);
			const child = root ? this.resolve(root) : void 0;
			if (child && ticket && child.root.parentElement?.closest("[data-interact-id]") === parent.root) inputs.set(child, ticket);
		}
		return inputs;
	}
};

// resources/ts/dom/morph.ts
/**
* Create a keyed morph operation using the host application's Alpine instance.
*
* Signed child placeholders preserve the existing child root and its local state.
* All other markup remains subject to Alpine Morph's normal lifecycle behavior.
*/
function morphRoot(Alpine) {
	return (root, replacement) => {
		if (root.hasAttribute("data-interact-loading") && !replacement.hasAttribute("data-interact-loading")) Alpine.mutateDom(() => {
			const placeholder = document.createElement("div");
			placeholder.append(...root.childNodes);
			Alpine.destroyTree(placeholder);
		});
		Alpine.morph(root, replacement, {
			key: (node) => node instanceof Element ? node.getAttribute("data-interact-id") ?? node.getAttribute("data-interact-preserve") ?? node.id : "",
			updating: (node, to, _childrenOnly, skip) => {
				if (node instanceof HTMLElement && to instanceof HTMLElement && node !== root && node.hasAttribute("data-interact-id") && to.getAttribute("data-interact-preserve") === node.getAttribute("data-interact-id")) skip();
				else if (node instanceof Element && node !== root && node.hasAttribute(Alpine.prefixed("interact:ignore"))) skip();
			}
		});
	};
}

// resources/ts/alpine.ts
/**
* Discover island clients and release their effects and resources with Alpine's DOM lifecycle.
*
* The returned map belongs to this installation. Morph clones share their original
* client for expression evaluation without acquiring another lifecycle owner.
*/
function registerIslands(Alpine, realtime, defaults) {
	Alpine.data("interact", () => ({}));
	const clients = /* @__PURE__ */ new WeakMap();
	const relationships = new Relationships(Alpine, (root) => clients.get(root));
	Alpine.interceptClone((from, to) => {
		const client = from instanceof HTMLElement ? clients.get(from) : void 0;
		if (client && to instanceof HTMLElement) clients.set(to, client);
	});
	Alpine.interceptInit(Alpine.skipDuringClone((element) => {
		if (!(element instanceof HTMLElement) || !element.hasAttribute("data-interact-id") || clients.has(element)) return;
		const client = new IslandClient(element, morphRoot(Alpine), Alpine.reactive, void 0, void 0, void 0, defaults);
		clients.set(element, client);
		relationships.register(client);
		client.attachRealtime(realtime);
		const effect = Alpine.effect(() => client.flushRealtime());
		Alpine.onElRemoved(element, () => {
			Alpine.release(effect);
			client.dispose();
		});
	}));
	return clients;
}

// resources/ts/bindings/poll.ts
/**
* Parse whole milliseconds or seconds without allowing overflowing browser timers.
*/
function pollBinding(modifiers, defaultInterval = 5e3) {
	let interval = defaultInterval;
	let durationSeen = false;
	let visible = false;
	for (const modifier of modifiers) {
		if (modifier === "visible" && !visible) {
			visible = true;
			continue;
		}
		if (durationSeen || !/^\d+(?:ms|s)$/.test(modifier)) throw new Error("Use one polling duration and an optional .visible modifier.");
		const milliseconds = modifier.endsWith("ms");
		interval = Number(modifier.slice(0, milliseconds ? -2 : -1)) * (milliseconds ? 1 : 1e3);
		if (!Number.isSafeInteger(interval) || interval < 1 || interval > 0x7fffffff) throw new Error("Polling intervals must be from 1 to 2147483647 milliseconds.");
		durationSeen = true;
	}
	return {
		interval,
		visible
	};
}

// resources/ts/bindings/custom-model.ts
/**
* Resolve a modelable property through the host Alpine evaluator, including its CSP build.
*/
function customModel(Alpine, element, expression) {
	path(expression);
	if (!/^[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)*$/.test(expression)) throw new Error("x-modelable requires a property path.");
	return {
		read() {
			const value = Alpine.evaluateRaw(element, expression);
			if (value === void 0) return void 0;
			if (!json(value)) throw new Error("Custom models require JSON values.");
			return clone({ value }).value;
		},
		write(value) {
			Alpine.evaluateRaw(element, `${expression} = __interactValue`, { scope: { __interactValue: value === void 0 ? void 0 : clone({ value }).value } });
		}
	};
}

// resources/ts/bindings/on.ts
/** Recognize the existing push and stream envelopes without trusting arbitrary DOM events. */
function eventMessage(value, type) {
	return record(value) && state(value.detail) && (type === "interact:push" ? typeof value.id === "string" && typeof value.topic === "string" && identifier$1(value.event) : identifier$1(value.name));
}
/**
* Bind x-interact:on expressions to named push and stream events in their owning island.
*
* The expression receives a local event with flat detail and the original envelope.
* Neither is redispatched, so existing raw observers retain their delivery semantics.
*/
function bindIslandEvent(root, element, name, receive) {
	const listener = (event) => {
		if (event.target !== root || !ownsIslandElement(root, element) || !(event instanceof CustomEvent)) return;
		const message = event.detail;
		if (!eventMessage(message, event.type)) return;
		if (("event" in message ? message.event : message.name) !== name) return;
		Promise.resolve(receive(new CustomEvent(name, { detail: message.detail }), message)).catch((cause) => window.reportError(cause));
	};
	root.addEventListener("interact:push", listener);
	root.addEventListener("interact:stream", listener);
	return () => {
		root.removeEventListener("interact:push", listener);
		root.removeEventListener("interact:stream", listener);
	};
}

// resources/ts/streaming/alpine.ts
/**
* Bind a provisional display target using Alpine's DOM initialization and cleanup.
*
* Replaced children are destroyed before removal; appended HTML initializes once.
* The caller attaches the returned cleanup to the owning directive's lifetime.
*/
function bindStream(Alpine, receiver, element, expression, modifiers) {
	return receiver.bind(element, expression, modifiers, Alpine.prefixed(""), (fragment, replace) => {
		Alpine.mutateDom(() => {
			if (replace) {
				const previous = document.createElement("div");
				previous.append(...element.childNodes);
				Alpine.destroyTree(previous);
				element.replaceChildren();
			}
			if (fragment.childNodes.length === 1 && fragment.firstChild instanceof Text && element.lastChild instanceof Text) {
				element.lastChild.appendData(fragment.firstChild.data);
				return;
			}
			const children = [...fragment.children];
			element.append(fragment);
			for (const child of children) if (child instanceof HTMLElement) Alpine.initTree(child);
		});
	});
}

// resources/ts/bindings/alpine.ts
/**
* Register Interact's public directives and bridge on the host Alpine instance.
*
* Alpine owns expression evaluation and directive cleanup. Interact resolves the
* nearest island and retains native model conversion and submission protection.
*/
function registerBindings(Alpine, resolve, pageBinding, defaults = defaultTiming) {
	Alpine.magic("server", (element) => resolve(element).bridge);
	Alpine.directive("interact", Alpine.skipDuringClone((element, { value, modifiers, expression, original }, { cleanup, effect }) => {
		if ((value === "navigate" || value === "persist" || value === "asset") && pageBinding) {
			cleanup(pageBinding(element, value, modifiers, expression));
			return;
		}
		const client = resolve(element);
		if (value === "on" || value?.startsWith("on:")) {
			const name = value.slice(3);
			if (!identifier$1(name) || modifiers.length || !expression.trim()) throw new Error("x-interact:on:event requires a literal event name and a non-empty Alpine expression without modifiers.");
			cleanup(bindIslandEvent(client.root, element, name, ($event, $message) => Alpine.evaluateRaw(element, expression, { scope: {
				$event,
				$message
			} })));
		} else if (value === "model") {
			if (element.hasAttribute(Alpine.prefixed("model")) || [...element.attributes].some((attribute) => attribute.name.startsWith(`${Alpine.prefixed("model")}.`))) throw new Error("Use one model binding per control; x-model and x-interact:model cannot be combined.");
			const modelable = element.getAttribute(Alpine.prefixed("modelable"));
			if (!expression.trim()) {
				if (modelable !== null || !(element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) throw new Error("Forms and custom models require an explicit state path; shorthand requires a native input, select, or textarea with a name.");
				cleanup(client.bindNamedModel(element, modifiers, defaults.debounce, Alpine.prefixed("")));
				return;
			}
			const binding = modelBinding(expression, modifiers, defaults.debounce);
			if (modelable !== null) {
				cleanup(client.bindCustomModel(element, binding, customModel(Alpine, element, modelable)));
				effect(() => client.customChanged(element));
			} else if (element instanceof HTMLFormElement) cleanup(client.bindForm(element, binding, Alpine.prefixed("")));
			else if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) cleanup(client.bindModel(element, binding));
			else throw new Error("x-interact:model requires an input, select, textarea, form, or x-modelable wrapper.");
		} else if (value === "stream") cleanup(bindStream(Alpine, client.streams, element, expression, modifiers));
		else if (value === "ignore") {
			if (element === client.root || modifiers.length || expression.trim()) throw new Error("x-interact:ignore requires an island descendant without an expression or modifiers.");
		} else if (value === "submit") {
			if (!(element instanceof HTMLFormElement) || modifiers.length || !expression.trim()) throw new Error("x-interact:submit requires a form and a non-empty Alpine expression without modifiers.");
			cleanup(client.bindSubmit(element, original, expression, (event) => Alpine.evaluateRaw(element, expression, { scope: { $event: event } })));
		} else if (value === "poll") cleanup(client.bindPoll(element, pollBinding(modifiers, defaults.pollInterval), () => expression.trim() ? Alpine.evaluateRaw(element, expression) : client.bridge.sync()));
		else throw new Error("Unknown x-interact directive. Use model, submit, poll, stream, on:event, ignore, navigate, persist, or asset.");
	})).before("modelable");
}

// resources/ts/index.ts
const installed = /* @__PURE__ */ new WeakSet();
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
function install(Alpine) {
	createInteract()(Alpine);
}
/** Create an Alpine plugin whose optional browser defaults override built-in timing. */
function createInteract(options = {}) {
	return (Alpine) => installConfigured(Alpine, options);
}
function installConfigured(Alpine, options) {
	if (installed.has(Alpine)) return;
	const defaults = timingDefaults(options);
	const realtime = new RealtimeCoordinator(options.realtime);
	document.dispatchEvent(new CustomEvent("interact:configure", { detail: { registerTransport: realtime.registerTransport.bind(realtime) } }));
	installed.add(Alpine);
	Alpine.plugin(morph);
	const clients = registerIslands(Alpine, realtime, defaults);
	const navigation = installNavigation(Alpine, (root, incoming) => clients.get(root)?.refreshContext(incoming), defaults);
	registerBindings(Alpine, (element) => {
		const root = element.closest("[data-interact-id]");
		const client = root === null ? void 0 : clients.get(root);
		if (!client) throw new Error("$server is only available inside an Interact island.");
		return client;
	}, (element, value, modifiers, expression) => navigationBinding(navigation, element, value, modifiers, expression), defaults);
}

export { IslandClient, createInteract, install as default, defineIslandComponent };