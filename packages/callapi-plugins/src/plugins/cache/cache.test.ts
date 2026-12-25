import { createFetchClient } from "@zayne-labs/callapi";
import { afterEach, expect, expectTypeOf, test, vi } from "vitest";
import {
	createFetchMock,
	createMockErrorResponse,
	createMockResponse,
} from "../../../tests/test-setup/fetch-mock";
import {
	cachePlugin,
	createLocalStorageCacheStore,
	createMemoryCacheStore,
	defineCacheStore,
	getCacheInfo,
	type CacheEntry,
	type CachePluginOptions,
} from "./index";

const createCountingFetch = () => {
	let version = 0;

	const fetchMock = vi.fn(() => {
		version++;
		return Promise.resolve(createMockResponse({ version }));
	});

	globalThis.fetch = fetchMock;

	return fetchMock;
};

const createFakeStorage = () => {
	const items = new Map<string, string>();

	return {
		getItem: (key: string) => items.get(key) ?? null,
		items,
		key: (index: number) => items.keys().toArray()[index] ?? null,
		get length() {
			return items.size;
		},
		removeItem: (key: string) => void items.delete(key),
		setItem: (key: string, value: string) => void items.set(key, value),
	};
};

const mockNow = (now: number) => vi.spyOn(Date, "now").mockReturnValue(now);

afterEach(() => {
	vi.restoreAllMocks();
});

test("Cache Plugin - initializes with correct metadata", () => {
	const plugin = cachePlugin();

	expect(plugin.id).toBe("cache");
	expect(plugin.name).toBe("Cache");
});

test("Cache Plugin - serves repeated GET requests from the cache", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({ baseURL: "https://api.example.com", plugins: [cachePlugin()] });

	const first = await client("/users");
	const second = await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(1);
	expect(second.data).toEqual(first.data);
	expect(second.response?.headers.get("content-type")).toContain("application/json");
});

test("Cache Plugin - only caches the configured methods", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({ baseURL: "https://api.example.com", plugins: [cachePlugin()] });

	await client("/users", { method: "POST" });
	await client("/users", { method: "POST" });

	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Cache Plugin - does not cache error responses", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = vi.fn(() => Promise.resolve(createMockErrorResponse({ message: "Down" }, 500)));
	globalThis.fetch = fetchMock;

	const client = createFetchClient({ baseURL: "https://api.example.com", plugins: [cachePlugin()] });

	await client("/users");
	await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Cache Plugin - refetches once the entry is older than maxAge", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ maxAge: 1000 })],
	});

	mockNow(0);
	await client("/users");

	mockNow(1001);
	const result = await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(2);
	expect(result.data).toEqual({ version: 2 });
});

test("Cache Plugin - stale-while-revalidate serves stale data and refreshes in the background", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ maxAge: 1000, policy: "stale-while-revalidate" })],
	});

	mockNow(0);
	await client("/users");

	mockNow(5000);
	const staleResult = await client("/users");

	expect(staleResult.data).toEqual({ version: 1 });
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

	const freshResult = await client("/users");

	expect(freshResult.data).toEqual({ version: 2 });
	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Cache Plugin - stale-while-revalidate refetches in the foreground past staleMaxAge", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ maxAge: 1000, policy: "stale-while-revalidate", staleMaxAge: 1000 })],
	});

	mockNow(0);
	await client("/users");

	mockNow(2001);
	const result = await client("/users");

	expect(result.data).toEqual({ version: 2 });
});

test("Cache Plugin - meta.cache.policy overrides the policy per request", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({ baseURL: "https://api.example.com", plugins: [cachePlugin()] });

	await client("/users");

	const noCacheResult = await client("/users", { meta: { cache: { policy: "no-cache" } } });
	const cachedResult = await client("/users");

	await client("/users", { meta: { cache: { policy: "no-store" } } });
	const afterNoStoreResult = await client("/users");

	expect(noCacheResult.data).toEqual({ version: 2 });
	expect(cachedResult.data).toEqual({ version: 2 });
	expect(afterNoStoreResult.data).toEqual({ version: 2 });
	expect(fetchMock).toHaveBeenCalledTimes(3);
});

test("Cache Plugin - getCacheKey controls which requests share an entry", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			cachePlugin({
				getCacheKey: (input) => new URL(input instanceof Request ? input.url : input).pathname,
			}),
		],
	});

	await client("/users", { query: { page: 1 } });
	await client("/users", { query: { page: 2 } });

	expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("Cache Plugin - a shared store can be cleared to invalidate entries", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	const store = createMemoryCacheStore();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ store })],
	});

	await client("/users");
	store.clear();
	await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Cache Plugin - localStorage store persists entries across plugin instances", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	const storage = createFakeStorage();
	storage.setItem("unrelated", "keep");

	const createClient = () =>
		createFetchClient({
			baseURL: "https://api.example.com",
			plugins: [cachePlugin({ store: createLocalStorageCacheStore({ storage }) })],
		});

	await createClient()("/users");
	const result = await createClient()("/users");

	expect(fetchMock).toHaveBeenCalledTimes(1);
	expect(result.data).toEqual({ version: 1 });
	expect(storage.items.keys().toArray()).toContain("callapi-cache:GET https://api.example.com/users");

	createLocalStorageCacheStore({ storage }).clear();

	expect(storage.items.keys().toArray()).toEqual(["unrelated"]);
});

test("Cache Plugin - localStorage store ignores write failures", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();
	const storage = createFakeStorage();
	storage.setItem = () => {
		throw new Error("QuotaExceededError");
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ store: createLocalStorageCacheStore({ storage }) })],
	});

	const result = await client("/users");

	expect(result.data).toEqual({ version: 1 });
});

const baseURL = "https://api.example.com";

test("Cache Plugin - default key keeps signed-in users apart", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = vi.fn<typeof fetch>((_input, init) => {
		const headers = new Headers(init?.headers);

		return Promise.resolve(
			createMockResponse({ user: headers.get("Authorization") ?? headers.get("Cookie") })
		);
	});
	globalThis.fetch = fetchMock;

	const storage = createFakeStorage();
	const store = createLocalStorageCacheStore({ storage });
	const client = createFetchClient({ baseURL, plugins: [cachePlugin({ store })] });

	const ann = await client("/me", { auth: "ann-token" });
	const bob = await client("/me", { auth: "bob-token" });
	const cookieUser = await client("/me", { headers: { Cookie: "session=eve" } });
	const annAgain = await client("/me", { auth: "ann-token" });

	expect(ann.data).toEqual({ user: "Bearer ann-token" });
	expect(bob.data).toEqual({ user: "Bearer bob-token" });
	expect(cookieUser.data).toEqual({ user: "session=eve" });
	expect(annAgain.data).toEqual(ann.data);
	expect(fetchMock).toHaveBeenCalledTimes(3);
	expect(storage.items.keys().toArray().join(" ")).not.toMatch(/token|session/);
});

test("Cache Plugin - default key includes text bodies and skips files", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	const client = createFetchClient({ baseURL, plugins: [cachePlugin({ methods: ["POST"] })] });

	const search = (term: string) => client("/search", { body: { term }, method: "POST" });

	await search("a");
	await search("b");
	await search("a");

	expect(fetchMock).toHaveBeenCalledTimes(2);

	const upload = () => client("/upload", { body: new FormData(), method: "POST" });

	await upload();
	await upload();

	expect(fetchMock).toHaveBeenCalledTimes(4);
});

test("Cache Plugin - getCacheKey can return undefined to skip the cache", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	const client = createFetchClient({ baseURL, plugins: [cachePlugin({ getCacheKey: () => undefined })] });

	await client("/users");
	await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Cache Plugin - never caches files, so they aren't corrupted", async () => {
	using ignoredMockFetch = createFetchMock();
	const bytes = new Uint8Array([137, 80, 255, 254]);
	const fetchMock = vi.fn(() =>
		Promise.resolve(new Response(bytes, { headers: { "Content-Type": "image/png" } }))
	);
	globalThis.fetch = fetchMock;

	const client = createFetchClient({ baseURL, plugins: [cachePlugin()] });

	await client("/logo", { responseType: "arrayBuffer" });
	const second = await client("/logo", { responseType: "arrayBuffer" });

	expect(new Uint8Array(second.data as ArrayBuffer)).toEqual(bytes);
	expect(fetchMock).toHaveBeenCalledTimes(2);
});

test.each(["text/event-stream", "application/json"])(
	"Cache Plugin - returns a %s response before it finishes streaming",
	async (contentType) => {
		using ignoredMockFetch = createFetchMock();
		const endlessStream = new ReadableStream({
			start: (controller) => controller.enqueue(new TextEncoder().encode("first")),
		});
		globalThis.fetch = () =>
			Promise.resolve(new Response(endlessStream, { headers: { "Content-Type": contentType } }));

		const client = createFetchClient({ baseURL, plugins: [cachePlugin()] });

		const result = await client("/events", { responseType: "stream" });
		const firstChunk = await (result.data as ReadableStream<Uint8Array>).getReader().read();

		expect(new TextDecoder().decode(firstChunk.value)).toBe("first");
	}
);

test("Cache Plugin - a broken store never fails the request", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const corruptStorage = createFakeStorage();
	corruptStorage.getItem = () => "{not json";

	const failingStore = defineCacheStore({
		get: () => Promise.reject(new Error("Store is down")),
		set: () => Promise.reject(new Error("Store is down")),
	});

	const stores = [createLocalStorageCacheStore({ storage: corruptStorage }), failingStore];

	for (const store of stores) {
		const client = createFetchClient({ baseURL, plugins: [cachePlugin({ store })] });

		// eslint-disable-next-line no-await-in-loop -- Each store is checked on its own
		const result = await client("/users");

		expect(result.error).toBeNull();
	}
});

test("Cache Plugin - localStorage store falls back to memory when storage is unavailable", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	vi.stubGlobal("localStorage", undefined);

	const store = createLocalStorageCacheStore();
	const client = createFetchClient({ baseURL, plugins: [cachePlugin({ store })] });

	await client("/users");
	await client("/users");

	expect(fetchMock).toHaveBeenCalledTimes(1);

	vi.unstubAllGlobals();
});

test("Cache Plugin - memory store removes the least recently used entry once full", () => {
	const store = createMemoryCacheStore({ maxEntries: 2 });
	const entry = { body: "", headers: [], status: 200, statusText: "OK", timestamp: 0 };

	store.set("a", entry);
	store.set("b", entry);
	store.get("a");
	store.set("c", entry);

	expect(store.get("a")).toEqual(entry);
	expect(store.get("b")).toBeUndefined();
	expect(store.get("c")).toEqual(entry);
});

test("Cache Plugin - a custom store only needs get and set", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	const savedEntries = new Map<string, string>();

	const store = defineCacheStore({
		get: async (key) => {
			expectTypeOf(key).toEqualTypeOf<string>();

			const entry = await Promise.resolve(savedEntries.get(key));

			return entry ? (JSON.parse(entry) as CacheEntry) : null;
		},
		set: async (key, entry) => {
			expectTypeOf(entry).toEqualTypeOf<CacheEntry>();

			await Promise.resolve(savedEntries.set(key, JSON.stringify(entry)));
		},
	});

	const client = createFetchClient({ baseURL, plugins: [cachePlugin({ store })] });

	await client("/users");
	const second = await client("/users");

	expect(second.data).toEqual({ version: 1 });
	expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("Cache Plugin - defineCacheStore types the methods the store has", () => {
	const store = defineCacheStore({ clear: () => {}, get: () => null, set: () => {} });

	expectTypeOf(store.clear).toBeFunction();
	expectTypeOf(store).not.toHaveProperty("delete");

	defineCacheStore({
		// @ts-expect-error -- misspelled method
		claer: () => {},
		get: () => null,
		set: () => {},
	});

	// @ts-expect-error -- set is required
	defineCacheStore({ get: () => null });

	// @ts-expect-error -- get must return a cache entry
	defineCacheStore({ get: () => "text", set: () => {} });
});

test("Cache Plugin - skips signed-in requests where the token can't be hashed", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();
	vi.stubGlobal("crypto", undefined);

	const client = createFetchClient({ baseURL, plugins: [cachePlugin()] });

	await client("/me", { auth: "token" });
	const signedInResult = await client("/me", { auth: "token" });

	expect(signedInResult.error).toBeNull();
	expect(fetchMock).toHaveBeenCalledTimes(2);

	await client("/posts");
	await client("/posts");

	expect(fetchMock).toHaveBeenCalledTimes(3);

	vi.unstubAllGlobals();
});

const createFailingClient = async (context: { fail: typeof fetch; options?: CachePluginOptions }) => {
	const { fail, options } = context;

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ maxAge: 1000, staleIfError: true, ...options })],
	});

	mockNow(0);
	await client("/users");

	mockNow(5000);
	globalThis.fetch = vi.fn(fail);

	return client;
};

const failWithNetworkError = () => Promise.reject(new TypeError("Failed to fetch"));

const failWhenAborted: typeof fetch = (_input, init) => {
	return new Promise((_resolve, reject) => {
		init?.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error));
	});
};

test.each([
	{ fail: failWithNetworkError, name: "network errors" },
	{
		fail: () => Promise.resolve(createMockErrorResponse({ message: "Down" }, 503)),
		name: "5xx responses",
	},
])("Cache Plugin - staleIfError serves the stale response on $name", async ({ fail }) => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const client = await createFailingClient({ fail });

	const { data, error, response } = await client("/users");

	expect(error).toBeNull();
	expect(data).toEqual({ version: 1 });
	expect(getCacheInfo(response)).toEqual({ cachedAt: new Date(0), isFromCache: true });
});

test("Cache Plugin - staleIfError also works with the no-cache policy", async () => {
	using ignoredMockFetch = createFetchMock();
	const fetchMock = createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin({ policy: "no-cache", staleIfError: true })],
	});

	await client("/users");
	const { data: newData } = await client("/users");

	expect(newData).toEqual({ version: 2 });
	expect(fetchMock).toHaveBeenCalledTimes(2);

	globalThis.fetch = vi.fn(failWithNetworkError);

	const { data } = await client("/users");

	expect(data).toEqual({ version: 2 });
});

test("Cache Plugin - staleIfError keeps 4xx errors and responses past staleMaxAge", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const signedOutClient = await createFailingClient({
		fail: () => Promise.resolve(createMockErrorResponse({ message: "Signed out" }, 401)),
	});

	const signedOutResult = await signedOutClient("/users");

	expect(signedOutResult.response?.status).toBe(401);

	createCountingFetch();

	const expiredClient = await createFailingClient({
		fail: failWithNetworkError,
		options: { staleMaxAge: 1000 },
	});

	const expiredResult = await expiredClient("/users");

	expect(expiredResult.error?.name).toBe("TypeError");
});

test("Cache Plugin - staleIfError is off by default", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const client = await createFailingClient({
		fail: failWithNetworkError,
		options: { staleIfError: undefined },
	});

	const { error } = await client("/users");

	expect(error?.name).toBe("TypeError");
});

test("Cache Plugin - staleIfError covers timeouts, but not canceled requests", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const client = await createFailingClient({ fail: failWhenAborted });

	const timedOutResult = await client("/users", { timeout: 20 });

	expect(timedOutResult.data).toEqual({ version: 1 });

	const controller = new AbortController();
	const promise = client("/users", { signal: controller.signal });

	setTimeout(() => controller.abort(), 20);

	const canceledResult = await promise;

	expect(canceledResult.error?.name).toBe("AbortError");
});

test("Cache Plugin - getCacheInfo tells cached and new responses apart", async () => {
	using ignoredMockFetch = createFetchMock();
	createCountingFetch();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [cachePlugin()],
	});

	mockNow(500);
	const newResult = await client("/users");
	const cachedResult = await client("/users");
	const clonedResult = await client("/users", { cloneResponse: true });

	expect(getCacheInfo(newResult.response)).toEqual({ cachedAt: null, isFromCache: false });
	expect(getCacheInfo(cachedResult.response)).toEqual({ cachedAt: new Date(500), isFromCache: true });
	expect(getCacheInfo(clonedResult.response).isFromCache).toBe(true);
	expect(getCacheInfo(null)).toEqual({ cachedAt: null, isFromCache: false });
});
