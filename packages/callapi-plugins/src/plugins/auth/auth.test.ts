import { createFetchClient } from "@zayne-labs/callapi";
import { definePlugin } from "@zayne-labs/callapi/utils";
import { afterEach, beforeEach, describe, expect, expectTypeOf, test, vi } from "vitest";
import {
	createFetchMock,
	createMockErrorResponse,
	createMockResponse,
} from "../../../tests/test-setup/fetch-mock";
import { mockUser } from "../../../tests/test-setup/fixtures";
import { authPlugin, defineTokenStore, type AuthPluginMeta } from "./auth";

const getAuthHeader = (init: RequestInit | undefined) => new Headers(init?.headers).get("Authorization");

const createTokenServer = (initialTokens?: { access: string; refresh: string }) => {
	const tokens: { access: string | null; refresh: string | null } = {
		access: "old-access",
		refresh: "refresh-token",
		...initialTokens,
	};

	let validAccessToken = "new-access";

	const fetchMock = vi.fn((_input: string | Request | URL, init?: RequestInit) => {
		const isAuthorized = getAuthHeader(init) === `Bearer ${validAccessToken}`;

		return Promise.resolve(
			isAuthorized ?
				createMockResponse(mockUser)
			:	createMockErrorResponse({ message: "Unauthorized" }, 401)
		);
	});

	globalThis.fetch = fetchMock;

	const tokenStore = defineTokenStore({
		getAccessToken: () => tokens.access,
		getRefreshToken: () => tokens.refresh,
	});

	const refresh = vi.fn(async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		tokens.access = "new-access";
		return true;
	});

	return {
		fetchMock,
		refresh,
		setValidAccessToken: (token: string) => (validAccessToken = token),
		tokens,
		tokenStore,
	};
};

const hooksExecutionModes = ["parallel", "sequential"] as const;

test("Auth Plugin - keeps the session when refresh returns a result that failed to connect", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const clear = vi.fn();
	const onAuthFailure = vi.fn();

	const refreshClient = createFetchClient({
		customFetchImpl: () => Promise.reject(new TypeError("Failed to fetch")),
	});

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			authPlugin({
				onAuthFailure,
				refresh: () => refreshClient("https://api.example.com/refresh"),
				tokenStore: { ...server.tokenStore, clear },
			}),
		],
	});

	const result = await client("/users/1");
	await new Promise((resolve) => setTimeout(resolve, 20));

	expect(result.error?.message).toBe("Failed to fetch");
	expect(clear).not.toHaveBeenCalled();
	expect(onAuthFailure).not.toHaveBeenCalled();
});

test("Auth Plugin - refresh must return how it went", () => {
	// @ts-expect-error -- Returns nothing, so a failed refresh would look like it worked
	authPlugin({ refresh: () => {} });
});

test("defineTokenStore - keeps the methods it was given and rejects unknown ones", () => {
	const tokenStore = defineTokenStore({
		clear: () => {},
		getAccessToken: () => "access-token",
	});

	expect(tokenStore.getAccessToken()).toBe("access-token");
	expectTypeOf(tokenStore.clear).toEqualTypeOf<() => void>();
	expectTypeOf(tokenStore).not.toHaveProperty("getRefreshToken");

	// @ts-expect-error -- Misspelled method
	defineTokenStore({ getAcessToken: () => "access-token" });

	// @ts-expect-error -- A token must be a string, `null` or `undefined`
	defineTokenStore({ getAccessToken: () => 42 });
});

beforeEach(() => {
	vi.stubGlobal("window", globalThis);
	vi.stubGlobal("document", {});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

test("Auth Plugin - initializes with correct metadata", () => {
	const plugin = authPlugin();

	expect(plugin.id).toBe("auth");
	expect(plugin.name).toBe("Auth");
	expect(plugin.hooks).toBeDefined();
});

test("Auth Plugin - attaches the access token as a bearer token", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer({ access: "new-access", refresh: "refresh-token" });

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(result.data).toEqual(mockUser);
	expect(getAuthHeader(server.fetchMock.mock.calls[0]?.[1])).toBe("Bearer new-access");
});

test("Auth Plugin - tokenToAdd selects which token getter is used", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ tokenStore: server.tokenStore, tokenToAdd: "getRefreshToken" })],
	});

	await client("/users/1");

	expect(getAuthHeader(server.fetchMock.mock.calls[0]?.[1])).toBe("Bearer refresh-token");
});

test("Auth Plugin - meta.auth.skip skips the header and refresh for a request", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ refresh: server.refresh, tokenStore: server.tokenStore })],
	});

	const result = await client("/token/refresh", { meta: { auth: { skip: true } } });

	expect(getAuthHeader(server.fetchMock.mock.calls[0]?.[1])).toBeNull();
	expect(server.refresh).not.toHaveBeenCalled();
	expect(result.error?.name).toBe("HTTPError");
});

test("Auth Plugin - routesToSkip matches the current page route", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer({ access: "new-access", refresh: "refresh-token" });
	vi.stubGlobal("location", { pathname: "/auth/signin" });

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ routesToSkip: ["/auth/**"], tokenStore: server.tokenStore })],
	});

	await client("/users/1");

	expect(getAuthHeader(server.fetchMock.mock.calls[0]?.[1])).toBeNull();
});

describe.each(hooksExecutionModes)("Auth Plugin - hooksExecutionMode: %s", (hooksExecutionMode) => {
	test("refreshes the session on 401 and refetches with the new token", async () => {
		using ignoredMockFetch = createFetchMock();
		const server = createTokenServer();

		const client = createFetchClient({
			baseURL: "https://api.example.com",
			hooksExecutionMode,
			plugins: [authPlugin({ refresh: server.refresh, tokenStore: server.tokenStore })],
		});

		const result = await client("/users/1");

		expect(result.error).toBeNull();
		expect(result.data).toEqual(mockUser);
		expect(server.refresh).toHaveBeenCalledWith({ refreshToken: "refresh-token" });
		expect(server.fetchMock).toHaveBeenCalledTimes(2);
		expect(getAuthHeader(server.fetchMock.mock.calls[1]?.[1])).toBe("Bearer new-access");
	});

	test("concurrent 401s share a single refresh", async () => {
		using ignoredMockFetch = createFetchMock();
		const server = createTokenServer();

		const client = createFetchClient({
			baseURL: "https://api.example.com",
			dedupeStrategy: "none",
			hooksExecutionMode,
			plugins: [authPlugin({ refresh: server.refresh, tokenStore: server.tokenStore })],
		});

		const results = await Promise.all([client("/users/1"), client("/users/2"), client("/users/3")]);

		expect(server.refresh).toHaveBeenCalledTimes(1);
		expect(results.map((result) => result.data)).toEqual([mockUser, mockUser, mockUser]);
	});

	test("tells other plugins' onError how the recovery ended", async () => {
		using ignoredMockFetch = createFetchMock();
		const server = createTokenServer();

		const finalErrorNames: Array<string | undefined> = [];

		const spyPlugin = definePlugin({
			hooks: {
				onError: async (ctx) => {
					const meta = ctx.options.meta as AuthPluginMeta | undefined;
					const finalError = await meta?.auth?.finalError;
					finalErrorNames.push(finalError?.name);
				},
			},
			id: "spy",
			name: "Spy",
		});

		const client = createFetchClient({
			baseURL: "https://api.example.com",
			hooksExecutionMode,
			plugins: [authPlugin({ refresh: server.refresh, tokenStore: server.tokenStore }), spyPlugin],
		});

		server.setValidAccessToken("never-valid");

		const sharedConfig = { meta: { auth: {} } };

		await client("/users/1", sharedConfig);

		expect(finalErrorNames).toEqual([undefined, "AuthFailureError"]);
		expect(sharedConfig.meta.auth).toEqual({});
	});
});

test("Auth Plugin - calls onAuthFailure and returns AuthFailureError when refresh fails", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			authPlugin({
				authFailureMessage: "Session expired",
				onAuthFailure,
				refresh: () => false,
				tokenStore: server.tokenStore,
			}),
		],
	});

	const result = await client("/users/1");

	expect(result.error?.name).toBe("AuthFailureError");
	expect(result.error?.message).toBe("Session expired");
	await vi.waitFor(() => expect(onAuthFailure).toHaveBeenCalledTimes(1));
	expect(onAuthFailure.mock.calls[0]?.[0]).toMatchObject({ reason: "refresh-failed" });
});

test("Auth Plugin - a refresh that can't reach the server keeps the session", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const clear = vi.fn();
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			authPlugin({
				onAuthFailure,
				refresh: () => Promise.reject(new TypeError("Failed to fetch")),
				tokenStore: { ...server.tokenStore, clear },
			}),
		],
	});

	const result = await client("/users/1");
	await new Promise((resolve) => setTimeout(resolve, 20));

	expect(result.error?.message).toBe("Failed to fetch");
	expect(onAuthFailure).not.toHaveBeenCalled();
	expect(clear).not.toHaveBeenCalled();
});

test.each([
	{ expectedError: "AuthFailureError", expectedFailures: 1, status: 401 },
	{ expectedError: "HTTPError", expectedFailures: 0, status: 503 },
])(
	"Auth Plugin - reads a CallApi result returned from refresh, status: $status",
	async ({ expectedError, expectedFailures, status }) => {
		using ignoredMockFetch = createFetchMock();
		const server = createTokenServer();
		const onAuthFailure = vi.fn();

		const refreshClient = createFetchClient({
			customFetchImpl: () => createMockErrorResponse({ message: "Refresh failed" }, status),
		});

		const client = createFetchClient({
			baseURL: "https://api.example.com",
			plugins: [
				authPlugin({
					onAuthFailure,
					refresh: () => refreshClient("https://api.example.com/refresh"),
					tokenStore: server.tokenStore,
				}),
			],
		});

		const result = await client("/users/1");
		await new Promise((resolve) => setTimeout(resolve, 20));

		expect(result.error?.name).toBe(expectedError);
		expect(onAuthFailure).toHaveBeenCalledTimes(expectedFailures);
		expect(server.fetchMock).toHaveBeenCalledTimes(1);
	}
);

test("Auth Plugin - missing refresh token calls onAuthFailure without refreshing", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	server.tokens.refresh = null;
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ onAuthFailure, refresh: server.refresh, tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(server.refresh).not.toHaveBeenCalled();
	expect(result.error?.name).toBe("AuthFailureError");
	await vi.waitFor(() =>
		expect(onAuthFailure.mock.calls[0]?.[0]).toMatchObject({ reason: "missing-refresh-token" })
	);
});

test("Auth Plugin - without refresh, a 401 goes straight to onAuthFailure after the delay", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ authFailureDelay: 50, onAuthFailure, tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(result.error?.name).toBe("AuthFailureError");
	expect(onAuthFailure).not.toHaveBeenCalled();

	await vi.waitFor(() =>
		expect(onAuthFailure.mock.calls[0]?.[0]).toMatchObject({ reason: "unauthorized" })
	);
});

test("Auth Plugin - stops after the refetch limit when the new token is still rejected", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	server.setValidAccessToken("never-valid");
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ onAuthFailure, refresh: server.refresh, tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(server.refresh).toHaveBeenCalledTimes(1);
	expect(server.fetchMock).toHaveBeenCalledTimes(2);
	expect(result.error?.name).toBe("AuthFailureError");
	await vi.waitFor(() =>
		expect(onAuthFailure.mock.calls[0]?.[0]).toMatchObject({ reason: "refetch-limit-reached" })
	);
});

test("Auth Plugin - concurrent failures call onAuthFailure once", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "none",
		plugins: [authPlugin({ onAuthFailure, refresh: () => false, tokenStore: server.tokenStore })],
	});

	await Promise.all([client("/users/1"), client("/users/2")]);

	await vi.waitFor(() => expect(onAuthFailure).toHaveBeenCalledTimes(1));
});

test.each([
	{ name: "without refresh", refresh: undefined },
	{ name: "when refresh fails", refresh: () => false },
])("Auth Plugin - exempt pages keep the original error, $name", async ({ refresh }) => {
	using ignoredMockFetch = createFetchMock();
	vi.stubGlobal("location", { pathname: "/auth/signin" });
	const server = createTokenServer();
	const clear = vi.fn();
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			authPlugin({
				onAuthFailure,
				refresh,
				routesToExemptFromAuthFailure: ["/auth/**"],
				tokenStore: { ...server.tokenStore, clear },
			}),
		],
	});

	const result = await client("/users/1");
	await new Promise((resolve) => setTimeout(resolve, 20));

	expect(result.error?.name).toBe("HTTPError");
	expect(result.error?.message).toBe("Unauthorized");
	expect(result.response?.status).toBe(401);
	expect(server.fetchMock).toHaveBeenCalledTimes(1);
	expect(clear).toHaveBeenCalledTimes(1);
	expect(onAuthFailure).not.toHaveBeenCalled();
});

test("Auth Plugin - does not clear a session that was stored after the request was sent", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	const clear = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ tokenStore: { ...server.tokenStore, clear } })],
	});

	const pendingResult = client("/users/1", {
		onRequestReady: () => {
			server.tokens.access = "signed-in-again";
		},
	});

	await pendingResult;

	expect(clear).not.toHaveBeenCalled();
});

test("Auth Plugin - on the server, onAuthFailure is not called and users don't share a refresh", async () => {
	vi.unstubAllGlobals();
	using ignoredMockFetch = createFetchMock();
	createTokenServer();
	const onAuthFailure = vi.fn();
	const refresh = vi.fn(async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return false;
	});

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		dedupeStrategy: "none",
		plugins: [authPlugin({ onAuthFailure, refresh })],
	});

	const results = await Promise.all([client("/users/1"), client("/users/2")]);
	await new Promise((resolve) => setTimeout(resolve, 20));

	expect(results.map((result) => result.error?.name)).toEqual(["AuthFailureError", "AuthFailureError"]);
	expect(refresh).toHaveBeenCalledTimes(2);
	expect(onAuthFailure).not.toHaveBeenCalled();
});

test("Auth Plugin - requireRefreshToken fails the request before it is sent", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	server.tokens.refresh = null;
	const onAuthFailure = vi.fn();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ onAuthFailure, requireRefreshToken: true, tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(server.fetchMock).not.toHaveBeenCalled();
	expect(result.error?.name).toBe("AuthFailureError");
	await vi.waitFor(() => expect(onAuthFailure).toHaveBeenCalledTimes(1));
});

test("Auth Plugin - ignores errors that shouldRefresh rejects", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();
	globalThis.fetch = vi.fn().mockResolvedValue(createMockErrorResponse({ message: "Forbidden" }, 403));

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [authPlugin({ refresh: server.refresh, tokenStore: server.tokenStore })],
	});

	const result = await client("/users/1");

	expect(server.refresh).not.toHaveBeenCalled();
	expect(result.error?.name).toBe("HTTPError");
});

test("Auth Plugin - custom shouldRefresh decides which errors trigger a refresh", async () => {
	using ignoredMockFetch = createFetchMock();
	const server = createTokenServer();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			authPlugin({
				refresh: server.refresh,
				shouldRefresh: (error) => (error.errorData as { code?: string }).code === "token_not_valid",
				tokenStore: server.tokenStore,
			}),
		],
	});

	const result = await client("/users/1");

	expect(server.refresh).not.toHaveBeenCalled();
	expect(result.error?.name).toBe("HTTPError");
});

test("Auth Plugin - types page routes and error data from its context", () => {
	authPlugin<{ ErrorData: { code: string }; PageRoute: "/auth/signin" | "/dashboard" }>({
		// @ts-expect-error -- Not one of the page routes
		routesToExemptFromAuthFailure: ["/dashboard", "/auth/**", "/dashbord"],
		shouldRefresh: (error) => error.errorData.code === "token_not_valid",
	});
});
