import { expect, test, vi } from "vitest";
import { z } from "zod";
import { createFetchClient } from "../../src";
import { waitFor } from "../../src/utils/common";
import {
	createFetchMock,
	getFetchCallCount,
	mockFetchError,
	mockFetchSuccess,
} from "../test-setup/fetch-mock";
import { mockUser } from "../test-setup/fixtures";

const mockPendingFetchSuccess = (mockFetch: ReturnType<typeof createFetchMock>) => {
	// eslint-disable-next-line ts-eslint/no-invalid-void-type -- Ignore
	const { resolve: releaseFetch, promise: pendingFetch } = Promise.withResolvers<void>();

	mockFetch.mockImplementation(async () => {
		await pendingFetch;

		return Response.json(mockUser);
	});

	return releaseFetch;
};

test("Dedupe Keys - uses custom string dedupe key to deduplicate different endpoints", async () => {
	using mockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeKey: "shared-key",
		dedupeStrategy: "defer",
	});

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const resultsPromise = Promise.all([client("/users/1"), client("/users/2"), client("/config")]);

	// == Poll rather than wait a fixed delay, so a busy machine can't make the request look unsent
	await vi.waitFor(() => expect(getFetchCallCount()).toBe(1));

	releaseFetch();
	const results = await resultsPromise;

	// == Still one fetch after every request settled, so the duplicates shared it
	expect(getFetchCallCount()).toBe(1);

	for (const result of results) {
		expect(result.data).toBeDefined();
	}
});

test("Dedupe Keys - default key works with a recursive schema", async () => {
	using ignoredMockFetch = createFetchMock();
	const userSchema = z.object({
		id: z.number(),
		get manager() {
			return userSchema.optional();
		},
	});
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		schema: { routes: { "@get/user": { data: userSchema } } },
	});

	mockFetchSuccess({ id: 1, manager: { id: 2 } });

	const result = await client("@get/user");

	expect(result.data).toEqual({ id: 1, manager: { id: 2 } });
});

const createFileBody = (content: string) => {
	const formData = new FormData();
	formData.append("file", new Blob([content]), "file.txt");

	return formData;
};

test.each([
	["JSON", { id: 1 }, { id: 2 }],
	["FormData", createFileBody("first"), createFileBody("second")],
	["Blob", new Blob(["first"]), new Blob(["second"])],
	["ArrayBuffer", new Uint8Array([1]).buffer, new Uint8Array([2]).buffer],
	["URLSearchParams", new URLSearchParams("id=1"), new URLSearchParams("id=2")],
])("Dedupe Keys - default key keeps different %s bodies apart", async (_type, firstBody, secondBody) => {
	using mockFetch = createFetchMock();
	const client = createFetchClient({ baseURL: "https://api.example.com" });

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const firstRequest = client("/upload", { body: firstBody, method: "POST" });
	const secondRequest = client("/upload", { body: secondBody, method: "POST" });

	await vi.waitFor(() => expect(getFetchCallCount()).toBe(2));
	releaseFetch();

	const [firstResult, secondResult] = await Promise.all([firstRequest, secondRequest]);

	expect(firstResult.error).toBeNull();
	expect(secondResult.error).toBeNull();
	expect(getFetchCallCount()).toBe(2);
});

test.each([
	["auth", { auth: "first" }, { auth: "second" }],
	["headers", { headers: { "X-Id": "1" } }, { headers: { "X-Id": "2" } }],
	[
		"Headers instances",
		{ headers: new Headers({ "X-Id": "1" }) },
		{ headers: new Headers({ "X-Id": "2" }) },
	],
	["query", { query: { id: 1 } }, { query: { id: 2 } }],
])("Dedupe Keys - default key keeps different %s apart", async (_type, firstOptions, secondOptions) => {
	using mockFetch = createFetchMock();
	const client = createFetchClient({ baseURL: "https://api.example.com", dedupeStrategy: "defer" });

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const requests = [client("/user", firstOptions), client("/user", secondOptions)];

	await vi.waitFor(() => expect(getFetchCallCount()).toBe(2));
	releaseFetch();
	await Promise.all(requests);

	expect(getFetchCallCount()).toBe(2);
});

test.each([
	["JSON bodies", { body: { id: 1 }, method: "POST" }, { body: { id: 1 }, method: "POST" }],
	[
		"URLSearchParams bodies",
		{ body: new URLSearchParams("id=1"), method: "POST" },
		{ body: new URLSearchParams("id=1"), method: "POST" },
	],
	["requests with a different timeout", { timeout: 1000 }, { timeout: 2000 }],
	["requests with different meta", { meta: { id: 1 } }, { meta: { id: 2 } }],
] as const)(
	"Dedupe Keys - default key matches identical %s",
	async (_type, firstOptions, secondOptions) => {
		using mockFetch = createFetchMock();
		const client = createFetchClient({ baseURL: "https://api.example.com", dedupeStrategy: "defer" });

		const releaseFetch = mockPendingFetchSuccess(mockFetch);

		const requests = [client("/user", firstOptions as never), client("/user", secondOptions as never)];

		await vi.waitFor(() => expect(getFetchCallCount()).toBe(1));
		releaseFetch();
		await Promise.all(requests);

		expect(getFetchCallCount()).toBe(1);
	}
);

test("Dedupe Keys - default key works with meta that can't be serialized", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({ baseURL: "https://api.example.com" });
	const circularMeta: Record<string, unknown> = { id: 1n };
	circularMeta.self = circularMeta;

	mockFetchSuccess(mockUser);

	const result = await client("/user", { meta: circularMeta });

	expect(result.data).toEqual(mockUser);
});

test("Dedupe Keys - uses custom function dedupe key for granular control", async () => {
	using mockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeKey: (context) => {
			const match = context.options.fullURL?.match(/\/users\/(\d+)/);
			return match ? `user-${match[1]}` : (context.options.fullURL ?? "default");
		},
		dedupeStrategy: "defer",
	});

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const resultsPromise = Promise.all([client("/users/1?a=1"), client("/users/1?b=2")]);

	// == Poll rather than wait a fixed delay, so a busy machine can't make the request look unsent
	await vi.waitFor(() => expect(getFetchCallCount()).toBe(1));

	releaseFetch();
	const results = await resultsPromise;

	// == Still one fetch after every request settled, so the duplicates shared it
	expect(getFetchCallCount()).toBe(1);

	expect(results).toHaveLength(2);
});

test("Dedupe Keys - handles empty string dedupe key correctly", async () => {
	using mockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeKey: () => "",
		dedupeStrategy: "defer",
	});

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const resultsPromise = Promise.all([client("/users/1"), client("/users/2")]);

	// == Poll rather than wait a fixed delay, so a busy machine can't make the request look unsent
	await vi.waitFor(() => expect(getFetchCallCount()).toBe(1));

	releaseFetch();
	const results = await resultsPromise;

	// == Still one fetch after every request settled, so the duplicates shared it
	expect(getFetchCallCount()).toBe(1);

	expect(results[0].data).toBeDefined();
	expect(results[1].data).toBeDefined();
});

test("Dedupe Keys - disables deduplication when dedupe key function returns null", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeKey: () => null as never,
		dedupeStrategy: "defer",
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);

	const [result1, result2] = await Promise.all([client("/users/1"), client("/users/1")]);

	expect(result1.data).toBeDefined();
	expect(result2.data).toBeDefined();
	expect(getFetchCallCount()).toBe(2);
});

// --- Dedupe Scopes ---

test("Dedupe Scopes - isolates deduplication between different clients with local cache scope", async () => {
	using ignoredMockFetch = createFetchMock();
	const client1 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "local",
		dedupeStrategy: "defer",
	});

	const client2 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "local",
		dedupeStrategy: "defer",
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);

	const [result1, result2] = await Promise.all([client1("/users/1"), client2("/users/1")]);

	expect(result1.data).toBeDefined();
	expect(result2.data).toBeDefined();
	expect(getFetchCallCount()).toBe(2);
});

test("Dedupe Scopes - shares deduplication between clients with same global cache scope key", async () => {
	using mockFetch = createFetchMock();
	const client1 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "global",
		dedupeCacheScopeKey: "shared-cache-unique-2",
		dedupeStrategy: "defer",
	});

	const client2 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "global",
		dedupeCacheScopeKey: "shared-cache-unique-2",
		dedupeStrategy: "defer",
	});

	const releaseFetch = mockPendingFetchSuccess(mockFetch);

	const resultsPromise = Promise.all([client1("/users/1"), client2("/users/1")]);

	// == Poll rather than wait a fixed delay, so a busy machine can't make the request look unsent
	await vi.waitFor(() => expect(getFetchCallCount()).toBe(1));

	releaseFetch();
	const [result1, result2] = await resultsPromise;

	// == Still one fetch after every request settled, so the duplicates shared it
	expect(getFetchCallCount()).toBe(1);

	expect(result1.data).toBeDefined();
	expect(result2.data).toBeDefined();
});

test("Dedupe Scopes - isolates deduplication between different global cache scope keys", async () => {
	using ignoredMockFetch = createFetchMock();
	const client1 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "global",
		dedupeCacheScopeKey: "cache-unique-5",
		dedupeStrategy: "defer",
	});

	const client2 = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeCacheScope: "global",
		dedupeCacheScopeKey: "cache-unique-6",
		dedupeStrategy: "defer",
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);

	const [result1, result2] = await Promise.all([client1("/users/1"), client2("/users/1")]);

	expect(result1.data).toBeDefined();
	expect(result2.data).toBeDefined();
	expect(getFetchCallCount()).toBe(2);
});

test("Dedupe Strategies - cancel strategy aborts previous duplicate requests", async () => {
	using mockFetch = createFetchMock();

	// Mock fetch to respect abort signals
	mockFetch.mockImplementation(async (_url, init: RequestInit) => {
		// Simulate async operation to allow abort to happen
		await waitFor(0.01);

		// Check if aborted during the async operation
		if (init.signal?.aborted) {
			throw new DOMException("The operation was aborted", "AbortError");
		}

		return Response.json(mockUser, { status: 200 });
	});

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "cancel",
		throwOnError: true, // Make abort errors throw so they can be caught by Promise.allSettled
	});

	const firstRequestPromise = client("/users/1");
	const secondRequestPromise = client("/users/1");

	const results = await Promise.allSettled([firstRequestPromise, secondRequestPromise]);

	expect(results).toHaveLength(2);

	// First request should be rejected with AbortError
	expect(results[0].status).toBe("rejected");

	if (results[0].status === "rejected") {
		expect(results[0].reason).toBeInstanceOf(DOMException);
		expect(results[0].reason.name).toBe("AbortError");
		expect(results[0].reason.message).toContain("aborted");
	}

	// Second request should succeed
	expect(results[1].status).toBe("fulfilled");
});

test("Dedupe Strategies - defer strategy shares response between duplicate requests", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "defer",
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);

	const requests = [client("/users/1"), client("/users/1"), client("/users/1")];
	const results = await Promise.all(requests);

	expect(results).toHaveLength(3);
	for (const result of results) {
		expect(result.data).toBeDefined();
	}

	const isAllSameData = results.every(
		(result) => JSON.stringify(result.data) === JSON.stringify(results[0]?.data)
	);
	expect(isAllSameData).toBe(true);
});

test("Dedupe Strategies - none strategy allows duplicate requests to execute independently", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "none",
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);
	mockFetchSuccess(mockUser);

	const results = await Promise.all([client("/users/1"), client("/users/1"), client("/users/1")]);

	expect(results).toHaveLength(3);
	expect(getFetchCallCount()).toBe(3);
});

test("Dedupe Strategies - defer strategy shares error responses between requests", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "defer",
		resultMode: "all",
	});

	const errorData = { message: "User not found" };
	mockFetchError(errorData, { status: 404 });

	const requests = [client("/users/999"), client("/users/999")];
	const results = await Promise.all(requests);

	for (const result of results) {
		expect(result.error).toBeDefined();
		expect(result.data).toBeNull();
	}
});

test("Dedupe Strategies - supports dynamic function-based strategy selection", async () => {
	using ignoredMockFetch = createFetchMock();
	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: (context) => {
			return context.request.method === "GET" ? "defer" : "cancel";
		},
	});

	mockFetchSuccess(mockUser);
	mockFetchSuccess({ success: true });

	const result = await client("/users/1", { method: "GET" });
	const postResult = await client("/users", { body: { name: "Test" }, method: "POST" });

	expect(result.data).toBeDefined();
	expect(postResult.data).toBeDefined();
});
