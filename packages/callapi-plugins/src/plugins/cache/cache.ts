import type {
	CallApiRequestOptions,
	GetCallApiContext,
	NextOptions,
	RequestContext,
} from "@zayne-labs/callapi";
import { definePluginWithContext } from "@zayne-labs/callapi/utils";
import type { Awaitable } from "@zayne-labs/toolkit-type-helpers";
import { createMemoryCacheStore, type CacheStore } from "./stores";
import {
	defaultGetCacheKey,
	getEntryAge,
	getMethodAndURL,
	isCanceled,
	isTextResponse,
	readCacheEntry,
	saveCacheEntry,
	toResponse,
	type FetchParameters,
} from "./utils";

export type CachePolicy = "cache-first" | "no-cache" | "no-store" | "stale-while-revalidate";

export type CachePluginOptions = {
	/**
	 * Returns the key a response is stored under. Requests with the same key share a cached response.
	 *
	 * Return `undefined` to skip the cache for a request.
	 * @default The method, URL, text body, and a hash of the `Authorization` and `Cookie` headers
	 */
	getCacheKey?: (...parameters: FetchParameters) => Awaitable<string | undefined>;

	/**
	 * How long in milliseconds a cached response is fresh
	 * @default 60_000
	 */
	maxAge?: number;

	/**
	 * Request methods to cache
	 * @default ["GET"]
	 */
	methods?: string[];

	/**
	 * When to use the cache and when to fetch
	 * - `cache-first`: serve fresh cache, otherwise fetch
	 * - `stale-while-revalidate`: also serve stale cache (within `staleMaxAge`) while refetching in the background
	 * - `no-cache`: always fetch, but update the cache
	 * - `no-store`: bypass the cache entirely
	 * @default "cache-first"
	 */
	policy?: CachePolicy;

	/**
	 * Decides whether a response is stored. Only text and JSON responses can be, so files and event streams never are
	 * @default (response) => response.ok
	 */
	shouldCache?: (response: Response) => boolean;

	/**
	 * Serve the cached response, even if it's stale, when the request fails with a network error, a timeout or a 5xx status
	 * @default false
	 */
	staleIfError?: boolean;

	/**
	 * How long in milliseconds past `maxAge` a stale response can still be served, under `stale-while-revalidate` or `staleIfError`
	 * @default Infinity
	 */
	staleMaxAge?: number;

	/**
	 * Where responses are stored
	 * @default createMemoryCacheStore()
	 */
	store?: CacheStore;
};

export type CachePluginMeta = {
	cache?: CachePluginOptions;
};

const defaultMaxAge = 60_000;

const defaultMethods = ["GET"] satisfies Array<CallApiRequestOptions["method"]>;

export const cachePlugin = (cacheOptions?: CachePluginOptions) => {
	type CacheContext = GetCallApiContext<{ Meta: CachePluginMeta }>;

	const defaultStore = createMemoryCacheStore();

	const keysBeingRefetched = new Set<string>();

	const getCacheMetaAndDerivatives = (ctx: RequestContext<CacheContext>, parameters: FetchParameters) => {
		const cacheMeta: CachePluginOptions = { ...cacheOptions, ...ctx.options.meta?.cache };

		const methods = cacheMeta.methods ?? defaultMethods;

		const { method } = getMethodAndURL(...parameters);

		return {
			getCacheKey: cacheMeta.getCacheKey ?? defaultGetCacheKey,
			isCacheableMethod: methods.some((cacheableMethod) => cacheableMethod.toUpperCase() === method),
			maxAge: cacheMeta.maxAge ?? defaultMaxAge,
			policy: cacheMeta.policy ?? "cache-first",
			shouldCache: cacheMeta.shouldCache ?? ((response: Response) => response.ok),
			staleIfError: cacheMeta.staleIfError ?? false,
			staleMaxAge: cacheMeta.staleMaxAge ?? Infinity,
			store: cacheMeta.store ?? defaultStore,
		};
	};

	const refetchInBackground = (cacheKey: string, refetch: () => Promise<unknown>) => {
		if (keysBeingRefetched.has(cacheKey)) return;

		keysBeingRefetched.add(cacheKey);

		void refetch()
			.catch(() => {})
			.finally(() => keysBeingRefetched.delete(cacheKey));
	};

	return definePluginWithContext<CacheContext>()({
		/* eslint-disable perfectionist/sort-objects -- Keep plugin metadata first */
		id: "cache",
		name: "Cache",
		version: "1.0.0",

		middlewares: [
			/* eslint-enable perfectionist/sort-objects -- Keep plugin metadata first */
			async (ctx) => {
				const { init, input } = ctx;

				const {
					getCacheKey,
					isCacheableMethod,
					maxAge,
					policy,
					shouldCache,
					staleIfError,
					staleMaxAge,
					store,
				} = getCacheMetaAndDerivatives(ctx, [input, init]);

				if (policy === "no-store" || !isCacheableMethod) {
					return ctx.next();
				}

				const cacheKey = await getCacheKey(input, init);

				if (cacheKey === undefined) {
					return ctx.next();
				}

				const fetchAndCache = async (nextOptions?: NextOptions) => {
					const response = await ctx.next(nextOptions);

					if (isTextResponse(response) && shouldCache(response)) {
						// == Not awaited, so a response that streams in slowly isn't held back
						void saveCacheEntry({
							cacheKey,
							response: response.clone(),
							store,
						});
					}

					return response;
				};

				const cachedEntry = await readCacheEntry({ cacheKey, maxAge, staleMaxAge, store });

				if (!cachedEntry) {
					return fetchAndCache();
				}

				const isFresh = getEntryAge(cachedEntry) <= maxAge;

				const fetchOrServeCached = async () => {
					if (!staleIfError) {
						return fetchAndCache();
					}

					try {
						const response = await fetchAndCache();

						return response.status >= 500 ? toResponse(cachedEntry) : response;
					} catch (error) {
						if (isCanceled(init?.signal)) {
							throw error;
						}

						return toResponse(cachedEntry);
					}
				};

				switch (policy) {
					case "cache-first": {
						return isFresh ? toResponse(cachedEntry) : fetchOrServeCached();
					}

					case "no-cache": {
						return fetchOrServeCached();
					}

					case "stale-while-revalidate": {
						if (!isFresh) {
							// == Dropping the request's signal ensures the refetch continues even if the original request is canceled
							refetchInBackground(cacheKey, () => fetchAndCache({ init: { signal: null } }));
						}

						return toResponse(cachedEntry);
					}

					default: {
						policy satisfies never;
						throw new Error(`Invalid cache policy: ${policy}`);
					}
				}
			},
		],
	});
};
