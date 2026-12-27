import { expect, test, vi } from "vitest";
import { createTestFetchClient } from "../test-setup/callapi-setup";
import {
	createFetchMock,
	expectFetchCallCount,
	mockFetchSequence,
	resetFetchMock,
} from "../test-setup/fetch-mock";

test("Retry Conditions - uses custom retry condition correctly", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const retryCondition = vi.fn().mockResolvedValue(true);

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 2,
		retryCondition,
		retryStatusCodes: [500],
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	expect(retryCondition).toHaveBeenCalledTimes(2);
	expect(retryCondition).toHaveBeenCalledWith(
		expect.objectContaining({
			error: expect.objectContaining({
				errorData: { error: "Server error" },
				name: "HTTPError",
			}),
			response: expect.objectContaining({ status: 500 }),
		})
	);

	vi.useRealTimers();
});

test("Retry Conditions - handles async retry conditions correctly", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const retryCondition = vi.fn().mockImplementation(async () => {
		await new Promise((resolve) => setTimeout(resolve, 50));
		return true;
	});

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryCondition,
		retryStatusCodes: [500],
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	expect(retryCondition).toHaveBeenCalledTimes(1);
	expectFetchCallCount(2);

	vi.useRealTimers();
});

test("Retry Conditions - handles retry condition returning false", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const retryCondition = vi.fn().mockResolvedValue(false);

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 2,
		retryCondition,
		retryStatusCodes: [500],
	});

	mockFetchSequence([{ data: { error: "Server error" }, status: 500 }]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	const result = await promise;

	expect(result.error).toBeDefined();
	expect(retryCondition).toHaveBeenCalledTimes(1);
	expectFetchCallCount(1);

	vi.useRealTimers();
});

test("Retry Conditions - tracks retry attempt count accurately in condition context", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const retryCondition = vi.fn().mockResolvedValue(true);

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 3,
		retryCondition,
		retryStatusCodes: [500],
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	expect(retryCondition).toHaveBeenCalledTimes(3);
	const calls = retryCondition.mock.calls;
	expect(calls).toHaveLength(3);

	expect(calls[0]?.[0].options["~retryAttemptCount"] ?? 1).toBe(1);
	expect(calls[1]?.[0].options["~retryAttemptCount"]).toBe(2);
	expect(calls[2]?.[0].options["~retryAttemptCount"]).toBe(3);

	vi.useRealTimers();
});

// --- Retry Filtering ---

test("Retry Filtering - retries on specified status codes", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const statusCodes = [500, 502, 503, 504];

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryStatusCodes: statusCodes,
	});

	for (const statusCode of statusCodes) {
		resetFetchMock();
		mockFetchSequence([
			{ data: { error: "Server error" }, status: statusCode },
			{ data: { success: true }, status: 200 },
		]);

		const promise = client("/test");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(result.data).toEqual({ success: true });
		expectFetchCallCount(2);
	}

	vi.useRealTimers();
});

test("Retry Filtering - retries on any error status when retryStatusCodes is empty", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryStatusCodes: [],
	});

	mockFetchSequence([
		{ data: { error: "Not found" }, status: 404 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	const result = await promise;

	expect(result.data).toEqual({ success: true });
	expectFetchCallCount(2);

	vi.useRealTimers();
});

test("Retry Filtering - only retries statuses that may succeed later by default", async () => {
	using ignoredMockFetch = createFetchMock();

	const client = createTestFetchClient({ debugMode: false, retryAttempts: 1, retryDelay: 1 });

	mockFetchSequence([
		{ data: { error: "Unavailable" }, status: 503 },
		{ data: { success: true }, status: 200 },
	]);

	const { data } = await client("/test");

	expect(data).toEqual({ success: true });
	expectFetchCallCount(2);

	resetFetchMock();
	mockFetchSequence([{ data: { error: "Not found" }, status: 404 }]);

	const { error } = await client("/test");

	expect(error).toBeDefined();
	expectFetchCallCount(1);
});

test("Retry Filtering - only retries GET requests by default", async () => {
	using ignoredMockFetch = createFetchMock();

	const client = createTestFetchClient({ debugMode: false, retryAttempts: 1, retryDelay: 1 });

	mockFetchSequence([{ data: { error: "Unavailable" }, status: 503 }]);

	await client("/test", { method: "POST" });

	expectFetchCallCount(1);
});

test("Retry Filtering - respects allowed retry methods", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryMethods: ["GET"],
		retryStatusCodes: [500],
	});

	// Test allowed method (GET)
	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);
	const getPromise = client("/test", { method: "GET" });
	await vi.runAllTimersAsync();
	await getPromise;
	expectFetchCallCount(2);

	// Test disallowed method (POST)
	resetFetchMock();
	mockFetchSequence([{ data: { error: "Server error" }, status: 500 }]);
	const postPromise = client("/test", { method: "POST" });
	await vi.runAllTimersAsync();
	const result = await postPromise;
	expect(result.error).toBeDefined();
	expectFetchCallCount(1);

	vi.useRealTimers();
});

test("Retry Filtering - handles network errors with retries", async () => {
	using mockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryStatusCodes: [500],
	});

	mockFetch.mockRejectedValueOnce(new TypeError("Network error"));
	mockFetchSequence([{ data: { success: true }, status: 200 }]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	const result = await promise;

	expect(result.data).toEqual({ success: true });
	expectFetchCallCount(2);

	vi.useRealTimers();
});

test("Retry Filtering - respects maximum retry attempt limit", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 2,
		retryStatusCodes: [500],
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	const result = await promise;

	expect(result.error).toBeDefined();
	expectFetchCallCount(3);

	vi.useRealTimers();
});

// --- Retry Strategies ---

test("Retry Strategies - linear retry strategy retries with fixed delays", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 3,
		retryDelay: 1000,
		retryStatusCodes: [500],
		retryStrategy: "linear",
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const startTime = Date.now();
	const promise = client("/test");
	await vi.runAllTimersAsync();
	const result = await promise;
	const endTime = Date.now();

	expectFetchCallCount(4);
	expect(result.data).toEqual({ success: true });
	expect(endTime - startTime).toBeGreaterThanOrEqual(3000);

	vi.useRealTimers();
});

test("Retry Strategies - linear retry strategy uses custom delay function correctly", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const delayFn = vi.fn((ctx: { retryAttemptCount: number }) => ctx.retryAttemptCount * 500);

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 2,
		retryDelay: delayFn,
		retryStatusCodes: [500],
		retryStrategy: "linear",
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	expect(delayFn).toHaveBeenCalledTimes(2);
	expect(delayFn).toHaveBeenCalledWith(
		expect.objectContaining({
			response: expect.objectContaining({ status: 500 }),
			retryAttemptCount: 1,
		})
	);
	expect(delayFn).toHaveBeenCalledWith(expect.objectContaining({ retryAttemptCount: 2 }));

	vi.useRealTimers();
});

test("Retry Strategies - exponential retry strategy retries with backoff", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 3,
		retryDelay: 100,
		retryMaxDelay: 10000,
		retryStatusCodes: [500],
		retryStrategy: "exponential",
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const startTime = Date.now();
	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;
	const endTime = Date.now();

	expect(endTime - startTime).toBeGreaterThanOrEqual(700);
	expectFetchCallCount(4);

	vi.useRealTimers();
});

test("Retry Strategies - exponential retry strategy respects maximum delay limit", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 5,
		retryDelay: 1000,
		retryMaxDelay: 2000,
		retryStatusCodes: [500],
		retryStrategy: "exponential",
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const startTime = Date.now();
	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;
	const endTime = Date.now();

	expect(endTime - startTime).toBeGreaterThanOrEqual(5000);
	expect(endTime - startTime).toBeLessThan(8000);

	vi.useRealTimers();
});

test("Retry Delay - uses retryDelay even when a Retry-After header is sent", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryDelay: 100,
		retryStatusCodes: [429],
	});

	mockFetchSequence([
		{ data: { error: "Rate limited" }, headers: { "Retry-After": "2" }, status: 429 },
		{ data: { success: true }, status: 200 },
	]);

	const startTime = Date.now();
	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	const elapsed = Date.now() - startTime;

	expect(elapsed).toBeGreaterThanOrEqual(100);
	expect(elapsed).toBeLessThan(1000);
	expectFetchCallCount(2);
	vi.useRealTimers();
});

test("Retry Delay - a function can follow the Retry-After header", async () => {
	using ignoredMockFetch = createFetchMock();
	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		debugMode: false,
		retryAttempts: 1,
		retryDelay: ({ response }) => Number(response?.headers.get("Retry-After")) * 1000,
	});

	mockFetchSequence([
		{ data: { error: "Rate limited" }, headers: { "Retry-After": "2" }, status: 429 },
		{ data: { success: true }, status: 200 },
	]);

	const startTime = Date.now();
	const promise = client("/test");
	await vi.runAllTimersAsync();
	await promise;

	expect(Date.now() - startTime).toBeGreaterThanOrEqual(2000);
	expectFetchCallCount(2);
	vi.useRealTimers();
});

test("Retry with defer deduplication clears cache before retry", async () => {
	using _ignoredMockFetch = createFetchMock();

	vi.useFakeTimers({ shouldAdvanceTime: true });

	const client = createTestFetchClient({
		baseURL: "https://api.example.com",
		debugMode: false,
		dedupeKey: "test-request",
		dedupeStrategy: "defer",
		retryAttempts: 2,
		retryDelay: 10,
		retryStatusCodes: [500],
	});

	mockFetchSequence([
		{ data: { error: "Server error" }, status: 500 },
		{ data: { error: "Server error" }, status: 500 },
		{ data: { success: true }, status: 200 },
	]);

	const promise = client("/test", { resultMode: "all" });
	await vi.runAllTimersAsync();
	const result = await promise;

	// Retry should make new requests, not reuse the failed ones
	expect(result.data).toEqual({ success: true });
	expect(result.error).toBeNull();
	expectFetchCallCount(3);

	vi.useRealTimers();
});
