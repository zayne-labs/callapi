import { expect, test } from "vitest";
import { createFetchClient } from "../../src/createFetchClient";
import type { Middleware } from "../../src/middlewares";
import type { CallApiPlugin } from "../../src/plugins";
import { expectSuccessResult } from "../test-setup/assertions";
import { createFetchMock, createMockResponse } from "../test-setup/fetch-mock";
import { mockUser } from "../test-setup/fixtures";

type FetchMiddleware = Middleware;

test("middleware can return response without calling fetchImpl", async () => {
	using mockFetch = createFetchMock();

	const cachedResponse = createMockResponse({ cached: true, id: 999 });

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [() => cachedResponse],
	});

	const result = await client("/users/1");

	expectSuccessResult(result);
	expect(result.data).toEqual({ cached: true, id: 999 });
	expect(mockFetch).not.toHaveBeenCalled();
});

test("plugin middleware can short-circuit request", async () => {
	using mockFetch = createFetchMock();

	const mockResponse = createMockResponse({ mocked: true });
	const mockingPlugin: CallApiPlugin = {
		id: "mocking-plugin",
		name: "Mocking Plugin",
		middlewares: [() => mockResponse],
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [mockingPlugin],
	});

	const result = await client("/users/1");

	expectSuccessResult(result);
	expect(result.data).toEqual({ mocked: true });
	expect(mockFetch).not.toHaveBeenCalled();
});

test("per-request middleware can short-circuit request", async () => {
	using mockFetch = createFetchMock();

	const offlineResponse = createMockResponse({ offline: true });

	const client = createFetchClient({
		baseURL: "https://api.example.com",
	});

	const result = await client("/users/1", {
		middlewares: [() => offlineResponse],
	});

	expectSuccessResult(result);
	expect(result.data).toEqual({ offline: true });
	expect(result.response.status).toBe(200);
	expect(mockFetch).not.toHaveBeenCalled();
});

test("short-circuit stops middleware chain execution", async () => {
	using mockFetch = createFetchMock();
	const executionOrder: string[] = [];

	const shortCircuitMiddleware: FetchMiddleware = () => {
		executionOrder.push("short-circuit");
		return createMockResponse({ shortCircuited: true });
	};

	const baseMiddleware: FetchMiddleware = async (ctx) => {
		executionOrder.push("base");
		return ctx.next();
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [baseMiddleware],
	});

	await client("/users/1", {
		middlewares: [shortCircuitMiddleware],
	});

	// Per-request executes first and short-circuits (doesn't call base)
	expect(executionOrder).toEqual(["short-circuit"]);
	expect(mockFetch).not.toHaveBeenCalled();
});

test("conditional short-circuiting based on request URL", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));

	const cacheMiddleware: FetchMiddleware = async (ctx) => {
		const { input } = ctx;

		const url = input instanceof Request ? input.url : input.toString();

		// Short-circuit for cached endpoints
		if (url.includes("/cached")) {
			return createMockResponse({ cached: true });
		}

		// Pass through for non-cached endpoints
		return ctx.next();
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [cacheMiddleware],
	});

	// Cached endpoint - should short-circuit
	const cachedResult = await client("/cached/data");
	expectSuccessResult(cachedResult);
	expect(cachedResult.data).toEqual({ cached: true });
	expect(mockFetch).not.toHaveBeenCalled();

	// Non-cached endpoint - should call fetch
	const normalResult = await client("/users/1");
	expectSuccessResult(normalResult);
	expect(normalResult.data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledTimes(1);
});

test("middleware can short-circuit based on request method", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));

	const methodMiddleware: FetchMiddleware = async (ctx) => {
		// Short-circuit GET requests with cached response
		if (ctx.init?.method === "GET") {
			return createMockResponse({ cached: true, method: "GET" });
		}

		// Pass through other methods
		return ctx.next();
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [methodMiddleware],
	});

	// GET request - should short-circuit
	const result = await client("/users/1", { method: "GET" });
	expectSuccessResult(result);
	expect(result.data).toEqual({ cached: true, method: "GET" });
	expect(mockFetch).not.toHaveBeenCalled();

	// POST request - should call fetch
	const postResult = await client("/users", { method: "POST", body: { name: "test" } });
	expectSuccessResult(postResult);
	expect(postResult.data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledTimes(1);
});

test("middleware can short-circuit based on headers", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));

	const headerMiddleware: FetchMiddleware = async (ctx) => {
		const headers = new Headers(ctx.init?.headers);

		// Short-circuit if offline mode header is present
		if (headers.get("X-Offline-Mode") === "true") {
			return createMockResponse({ offline: true });
		}

		return ctx.next();
	};

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [headerMiddleware],
	});

	// With offline header - should short-circuit
	const offlineResult = await client("/users/1", {
		headers: { "X-Offline-Mode": "true" },
	});
	expectSuccessResult(offlineResult);
	expect(offlineResult.data).toEqual({ offline: true });
	expect(mockFetch).not.toHaveBeenCalled();

	// Without offline header - should call fetch
	const onlineResult = await client("/users/1");
	expectSuccessResult(onlineResult);
	expect(onlineResult.data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledTimes(1);
});
