/**
 * Common utility tests - flat structure
 */

import { expect, test, vi } from "vitest";
import {
	createCombinedSignal,
	createTimeoutSignal,
	deterministicHashFn,
	getBody,
	getHeaders,
	getInitFetchImpl,
	getMethod,
	omitKeys,
	pickKeys,
	splitConfig,
	waitFor,
} from "../../src/utils/common";
import { objectifyHeaders } from "../../src/utils/external";

test("Keys utils - omitKeys omits specified keys from object", () => {
	const obj = { a: 1, b: 2, c: 3 };
	expect(omitKeys(obj, ["b"])).toEqual({ a: 1, c: 3 });
});

test("Keys utils  - pickKeys picks specified keys from object", () => {
	const obj = { a: 1, b: 2, c: 3 };
	expect(pickKeys(obj, ["a", "c"])).toEqual({ a: 1, c: 3 });
});

test("Config utils - splitConfig correctly separate fetch options from extra options", () => {
	const config = { method: "POST", baseURL: "https://api.com", retry: { attempts: 3 } };
	const [fetchOpts, extraOpts] = splitConfig(config as never);
	expect(fetchOpts).toEqual({ method: "POST" });
	expect(extraOpts).toEqual({ baseURL: "https://api.com", retry: { attempts: 3 } });
});

test("Header utils - objectifyHeaders converts Headers instance or arrays to plain object", () => {
	const headers = new Headers({ "Content-Type": "application/json" });
	expect(objectifyHeaders(headers)).toEqual({ "content-type": "application/json" });

	expect(objectifyHeaders([["X-A", "B"]])).toEqual({ "X-A": "B" });
});

test("Header utils - objectifyHeaders leaves out headers set to undefined", () => {
	expect(objectifyHeaders({ "X-Gone": undefined, "X-Here": "1" })).toEqual({ "X-Here": "1" });
});

test("Header utils - getHeaders merges auth, body, and custom headers", () => {
	const result = getHeaders({
		auth: { type: "Bearer", value: "token" },
		body: { a: 1 },
		resolvedHeaders: { "X-Custom": "val" },
	});

	expect(result).toEqual(
		expect.objectContaining({
			Authorization: "Bearer token",
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-Custom": "val",
		})
	);
});

test("Method utils - getMethod returns uppercase method and prioritizes explicit method over URL prefix", () => {
	expect(getMethod({ initURL: "/test", method: "post" })).toBe("POST");
	expect(getMethod({ initURL: "@post/test", method: undefined })).toBe("POST");
	expect(getMethod({ initURL: "@post/test", method: "PUT" })).toBe("PUT");
	expect(getMethod({ initURL: "@head/test", method: undefined })).toBe("HEAD");
	expect(getMethod({ initURL: "@options/test", method: undefined })).toBe("OPTIONS");
});

test("Body utils - getBody serializes body correctly and respects custom serializers", () => {
	const body = { a: 1 };
	expect(
		getBody({ body, bodySerializer: undefined, bodyTransformer: undefined, resolvedHeaders: {} })
	).toBe(JSON.stringify(body));

	const custom = vi.fn().mockReturnValue("serialized");
	expect(getBody({ body, bodySerializer: custom, bodyTransformer: undefined, resolvedHeaders: {} })).toBe(
		"serialized"
	);
});

test("Body utils - getBody prioritizes bodyTransformer over bodySerializer", () => {
	const body = { a: 1 };
	const bodySerializer = vi.fn().mockReturnValue("serialized");
	const bodyTransformer = vi.fn().mockReturnValue("transformed");

	expect(getBody({ body, bodySerializer, bodyTransformer, resolvedHeaders: {} })).toBe("transformed");
	expect(bodySerializer).not.toHaveBeenCalled();
});

test("Body utils - getBody skips bodyTransformer when body is undefined", () => {
	const bodyTransformer = vi.fn();

	expect(
		getBody({
			body: undefined,
			bodySerializer: undefined,
			bodyTransformer,
			resolvedHeaders: {},
		})
	).toBeUndefined();
	expect(bodyTransformer).not.toHaveBeenCalled();
});

test("Body utils - getBody passes normalized headers to bodyTransformer", () => {
	const bodyTransformer = vi.fn(({ headers }: { headers: Headers }) => headers.get("content-type"));

	expect(
		getBody({
			body: { a: 1 },
			bodySerializer: undefined,
			bodyTransformer,
			resolvedHeaders: { "Content-Type": "application/custom" },
		})
	).toBe("application/custom");
});

test("Body utils - getBody handles form content types with casing and parameters", () => {
	const body = { name: "Ryan Zayne", role: "admin" };

	expect(
		getBody({
			body,
			bodySerializer: undefined,
			bodyTransformer: undefined,
			resolvedHeaders: { "Content-Type": "Application/X-Www-Form-Urlencoded; charset=UTF-8" },
		})
	).toBe("name=Ryan+Zayne&role=admin");
});

test("Body utils - getBody handles JSON content types with casing and parameters", () => {
	const body = { name: "Ryan" };

	expect(
		getBody({
			body,
			bodySerializer: undefined,
			bodyTransformer: undefined,
			resolvedHeaders: { "Content-Type": "Application/JSON; charset=UTF-8" },
		})
	).toBe(JSON.stringify(body));
});

test("Fetch utils - getInitFetchImpl returns provided or global fetch", () => {
	const custom = vi.fn();
	expect(getInitFetchImpl(custom)).toBe(custom);

	const originalFetch = globalThis.fetch;
	const mockGlobal = vi.fn();
	globalThis.fetch = mockGlobal;
	expect(getInitFetchImpl(undefined)).toBe(mockGlobal);
	globalThis.fetch = originalFetch;
});

test("Wait utils - waitUntil handles zero and non-zero delays", async () => {
	expect(waitFor(0)).toBeUndefined();

	const start = Date.now();

	await waitFor(50);

	expect(Date.now() - start).toBeGreaterThanOrEqual(45);
});

test("Signals utils - createCombinedSignal combines multiple signals", () => {
	const c1 = new AbortController();
	const combined = createCombinedSignal(c1.signal);
	expect(combined).toBeInstanceOf(AbortSignal);
	c1.abort();
	expect(combined?.aborted).toBe(true);
});

test("Signals utils - createTimeoutSignal creates a signal that times out", () => {
	const signal = createTimeoutSignal(100);
	expect(signal).toBeInstanceOf(AbortSignal);
});

test("Hash utils - deterministicHashFn creates consistent hashes", () => {
	const obj1 = { a: 1, b: 2 };
	const obj2 = { b: 2, a: 1 };
	expect(deterministicHashFn(obj1)).toBe(deterministicHashFn(obj2));
});
