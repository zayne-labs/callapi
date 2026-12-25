import type { FetchImpl } from "@zayne-labs/callapi";
import { isString } from "@zayne-labs/toolkit-type-helpers";
import type { CacheEntry, CacheStore } from "./stores";

export type FetchParameters = Parameters<FetchImpl>;

const nullBodyStatuses = new Set([101, 204, 205, 304]);

const textContentTypeRegex = /^(?:text\/(?!event-stream)|application\/(?:[^;]+\+)?(?:json|xml)\b)/i;

export const getMethodAndURL = (...[input, init]: FetchParameters) => {
	const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

	const url = input instanceof Request ? input.url : input.toString();

	return { method, url };
};

const hashText = async (text: string) => {
	try {
		const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

		return btoa(String.fromCodePoint(...new Uint8Array(hash)));
	} catch {
		// == Not available on plain `http` pages and in React Native
		return null;
	}
};

export const defaultGetCacheKey = async (...parameters: FetchParameters) => {
	const [input, init] = parameters;

	const body = init?.body ?? (input instanceof Request ? input.body : null);

	// == Files and streams can't be compared, so these requests are never cached
	if (body !== null && !isString(body)) return;

	const { method, url } = getMethodAndURL(...parameters);

	const requestKey = [method, url, body].filter(Boolean).join(" ");

	const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));

	const credentials = [headers.get("Authorization"), headers.get("Cookie")].filter(Boolean).join(" ");

	if (!credentials) {
		return requestKey;
	}

	// == Hashed, so a store like localStorage never holds the token itself
	const hashedCredentials = await hashText(credentials);

	if (!hashedCredentials) return;

	return `${requestKey} user:${hashedCredentials}`;
};

export const isTextResponse = (response: Response) => {
	return (
		nullBodyStatuses.has(response.status)
		|| textContentTypeRegex.test(response.headers.get("Content-Type") ?? "")
	);
};

const toCacheEntry = async (response: Response): Promise<CacheEntry> => ({
	body: nullBodyStatuses.has(response.status) ? null : await response.text(),
	headers: [...response.headers],
	status: response.status,
	statusText: response.statusText,
	timestamp: Date.now(),
});

// == Kept as a header because it's still there after the response is cloned
const cachedAtHeader = "X-CallApi-Cached-At";

export const toResponse = (entry: CacheEntry) => {
	const headers = new Headers(entry.headers);

	headers.set(cachedAtHeader, String(entry.timestamp));

	return new Response(entry.body, {
		headers,
		status: entry.status,
		statusText: entry.statusText,
	});
};

/**
 * @description Tells you whether a response came from the cache, and when it was saved
 *
 * @example
 * ```ts
 * const { response } = await callApi("/users");
 *
 * const { cachedAt, isFromCache } = getCacheInfo(response);
 * ```
 */
export const getCacheInfo = (response: Response | null | undefined) => {
	const timestamp = response?.headers.get(cachedAtHeader);

	return {
		cachedAt: timestamp ? new Date(Number(timestamp)) : null,
		isFromCache: Boolean(timestamp),
	};
};

export const isCanceled = (signal: AbortSignal | null | undefined) => {
	if (!signal?.aborted) {
		return false;
	}

	const isTimeout = signal.reason instanceof Error && signal.reason.name === "TimeoutError";

	return !isTimeout;
};

export const getEntryAge = (entry: CacheEntry) => Date.now() - entry.timestamp;

export const readCacheEntry = async (context: {
	cacheKey: string;
	maxAge: number;
	staleMaxAge: number;
	store: CacheStore;
}) => {
	const { cacheKey, maxAge, staleMaxAge, store } = context;

	try {
		const entry = await store.get(cacheKey);

		const isTooOldToServe = entry && getEntryAge(entry) > maxAge + staleMaxAge;

		return isTooOldToServe ? null : entry;
	} catch {
		// == A broken store counts as a cache miss, so the request still goes through
		return null;
	}
};

export const saveCacheEntry = async (context: {
	cacheKey: string;
	response: Response;
	store: CacheStore;
}) => {
	const { cacheKey, response, store } = context;

	try {
		await store.set(cacheKey, await toCacheEntry(response));
	} catch {
		// == The request already succeeded, so the response is simply not cached
	}
};
