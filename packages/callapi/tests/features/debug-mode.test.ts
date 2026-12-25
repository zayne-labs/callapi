import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFetchClient } from "../../src";

const isRunningInBrowser = "location" in globalThis;

const fetchUntilAborted = (_input: unknown, init?: RequestInit) => {
	return new Promise<Response>((_resolve, reject) => {
		const rejectWithReason = () => reject(init?.signal?.reason as Error);

		if (init?.signal?.aborted) {
			rejectWithReason();
			return;
		}

		init?.signal?.addEventListener("abort", rejectWithReason);
	});
};

const callApi = createFetchClient({
	baseURL: "https://api.example.com",
	customFetchImpl: fetchUntilAborted,
});

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

test("Debug mode - logs why a duplicate request was canceled", async () => {
	const firstRequest = callApi("/users", { timeout: 300 });
	const secondRequest = callApi("/users", { timeout: 300 });

	await Promise.all([firstRequest, secondRequest]);

	expect(console.warn).toHaveBeenCalledExactlyOnceWith(
		"[CallApi] Request canceled: a newer request with the same dedupe key replaced it.\n  [GET] https://api.example.com/users"
	);
});

test("Debug mode - logs the reason passed to your own signal", async () => {
	const controller = new AbortController();
	const request = callApi("/users", { signal: controller.signal });

	controller.abort(new DOMException("Left the page", "AbortError"));

	await request;

	expect(console.warn).toHaveBeenCalledExactlyOnceWith(
		"[CallApi] Request canceled: Left the page\n  [GET] https://api.example.com/users"
	);
});

test("Debug mode - logs which request timed out", async () => {
	await callApi("@post/users", { timeout: 10 });

	expect(console.error).toHaveBeenCalledExactlyOnceWith(
		"[CallApi] Request timed out after 10ms.\n  [POST] https://api.example.com/users"
	);
});

test("Debug mode - logs nothing when turned off", async () => {
	await callApi("/users", { debugMode: false, timeout: 10 });
	await callApi("/users", { baseURL: "", debugMode: false, timeout: 10 });

	expect(console.error).not.toHaveBeenCalled();
	expect(console.warn).not.toHaveBeenCalled();
});

test("Debug mode - does not log an error that is thrown", async () => {
	await expect(callApi("/users", { throwOnError: true, timeout: 10 })).rejects.toHaveProperty(
		"name",
		"TimeoutError"
	);

	expect(console.error).not.toHaveBeenCalled();
});

test.skipIf(isRunningInBrowser)("Debug mode - warns about a relative URL on the server", async () => {
	await callApi("/users", { baseURL: "", timeout: 10 });

	expect(console.warn).toHaveBeenCalledExactlyOnceWith(
		"[CallApi] Relative URLs can't be resolved on the server. Set an absolute `baseURL`.\n  [GET] /users"
	);
});

test("Debug mode - does not warn about a relative URL in the browser", async () => {
	!isRunningInBrowser && vi.stubGlobal("location", new URL("https://example.com"));

	await callApi("/users", { baseURL: "", timeout: 10 });

	expect(console.warn).not.toHaveBeenCalled();
});
