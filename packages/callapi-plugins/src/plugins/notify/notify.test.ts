import { createFetchClient } from "@zayne-labs/callapi";
import { isHTTPError } from "@zayne-labs/callapi/utils";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
	createFetchMock,
	createMockErrorResponse,
	createMockResponse,
	mockFetchError,
	mockFetchSuccess,
} from "../../../tests/test-setup/fetch-mock";
import { authPlugin } from "../auth";
import { notifyPlugin } from "./notify";

const createNotifyAdapter = () => ({ error: vi.fn(), success: vi.fn() });

beforeEach(() => {
	vi.stubGlobal("window", globalThis);
	vi.stubGlobal("document", {});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

test("Notify Plugin - initializes with correct metadata", () => {
	const plugin = notifyPlugin();

	expect(plugin.id).toBe("notify");
	expect(plugin.name).toBe("Notify");
});

test("Notify Plugin - notifies errors by default and successes only when enabled", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ notify })],
	});

	mockFetchSuccess({ message: "Saved" });
	await client("/users");

	expect(notify.success).not.toHaveBeenCalled();

	mockFetchSuccess({ message: "Saved" });
	await client("/users", { meta: { notify: { success: true } } });

	expect(notify.success).toHaveBeenCalledWith("Saved");

	mockFetchError({ message: "Bad input" }, 400);
	await client("/users");

	expect(notify.error).toHaveBeenCalledWith("Bad input");
});

test("Notify Plugin - shows every message in errorData.errors by default", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ notify })],
	});

	mockFetchError({ errors: { email: "Email is taken", password: ["Too short", "Needs a digit"] } }, 422);
	await client("/users");

	expect(notify.error.mock.calls).toEqual([["Email is taken"], ["Too short"], ["Needs a digit"]]);
});

test("Notify Plugin - errorMessage and successMessage customize the messages", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			notifyPlugin<{ Data: { title: string }; ErrorData: { detail: string } }>({
				errorMessage: (error) => (isHTTPError(error) ? error.errorData.detail : error.message),
				notify,
				success: true,
				successMessage: (data) => `Created ${data.title}`,
			}),
		],
	});

	mockFetchSuccess({ title: "Post" });
	await client("/posts");

	mockFetchError({ detail: "Not allowed" }, 403);
	await client("/posts");

	expect(notify.success).toHaveBeenCalledWith("Created Post");
	expect(notify.error).toHaveBeenCalledWith("Not allowed");
});

test("Notify Plugin - errorsToSkip and errorsToSkipCondition skip errors", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			notifyPlugin({
				errorsToSkip: ["TypeError"],
				errorsToSkipCondition: (error) => error.message === "Ignored",
				notify,
			}),
		],
	});

	globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
	await client("/users");

	mockFetchError({ message: "Ignored" }, 400);
	await client("/users");

	expect(notify.error).not.toHaveBeenCalled();
});

test("Notify Plugin - endpointsToSkip matches route keys, filtered by page routes", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();
	vi.stubGlobal("location", { pathname: "/dashboard/settings" });

	type RouteKeys = "/posts" | "/users";

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			notifyPlugin<{ RouteKey: RouteKeys }>({
				endpointsToSkip: [
					{ endpoints: ["/users"], on: "error", routesInclude: ["/dashboard/**"] },
					{ endpoints: ["/posts"], on: "errorAndSuccess", routesExclude: ["/dashboard/**"] },
				],
				notify,
			}),
		],
	});

	mockFetchError({ message: "Users failed" }, 500);
	await client("/users");

	mockFetchError({ message: "Posts failed" }, 500);
	await client("/posts");

	expect(notify.error.mock.calls).toEqual([["Posts failed"]]);
});

test("Notify Plugin - meta.notify.error = false disables error notifications for a request", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ notify })],
	});

	mockFetchError({ message: "Hidden" }, 400);
	await client("/users", { meta: { notify: { error: false } } });

	expect(notify.error).not.toHaveBeenCalled();
});

test("Notify Plugin - errorMessage and successMessage accept plain text", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ notify })],
	});

	mockFetchSuccess({ id: 1 });
	await client("/users", { meta: { notify: { success: true, successMessage: "Password saved" } } });

	mockFetchError({ message: "Bad input" }, 400);
	await client("/users", { meta: { notify: { errorMessage: ["Not saved", "Try again"] } } });

	expect(notify.success.mock.calls).toEqual([["Password saved"]]);
	expect(notify.error.mock.calls).toEqual([["Not saved"], ["Try again"]]);
});

test("Notify Plugin - falls back to error.message when errorData.errors has no messages", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ notify })],
	});

	mockFetchError({ errors: {}, message: "Bad input" }, 400);
	await client("/users");

	expect(notify.error.mock.calls).toEqual([["Bad input"]]);
});

test("Notify Plugin - errorAndSuccess on a request overrides error on the plugin", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ error: true, notify })],
	});

	mockFetchError({ message: "Hidden" }, 400);
	await client("/users", { meta: { notify: { errorAndSuccess: false } } });

	expect(notify.error).not.toHaveBeenCalled();
});

test("Notify Plugin - errorsToSkipCondition receives the request's options", async () => {
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [
			notifyPlugin({
				errorsToSkipCondition: (_error, { options }) => options.initURL?.startsWith("@get/"),
				notify,
			}),
		],
	});

	mockFetchError({ message: "Read denied" }, 403);
	await client("@get/users");

	mockFetchError({ message: "Write denied" }, 403);
	await client("@post/users");

	expect(notify.error.mock.calls).toEqual([["Write denied"]]);
});

test("Notify Plugin - shows nothing on the server", async () => {
	vi.unstubAllGlobals();
	using ignoredMockFetch = createFetchMock();
	const notify = createNotifyAdapter();

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [notifyPlugin({ errorAndSuccess: true, notify })],
	});

	mockFetchSuccess({ message: "Saved" });
	await client("/users");

	mockFetchError({ message: "Bad input" }, 400);
	await client("/users");

	expect(notify.success).not.toHaveBeenCalled();
	expect(notify.error).not.toHaveBeenCalled();
});

describe.each(["parallel", "sequential"] as const)(
	"Notify Plugin - with authPlugin, hooksExecutionMode: %s",
	(hooksExecutionMode) => {
		test("does not notify the 401 that auth recovers from", async () => {
			using ignoredMockFetch = createFetchMock();
			const notify = createNotifyAdapter();
			let accessToken = "old";

			globalThis.fetch = vi.fn((_input: string, init?: RequestInit) => {
				const isAuthorized = new Headers(init?.headers).get("Authorization") === "Bearer new";

				return Promise.resolve(
					isAuthorized ?
						createMockResponse({ message: "ok" })
					:	createMockErrorResponse({ message: "Unauthorized" }, 401)
				);
			}) as never;

			const client = createFetchClient({
				baseURL: "https://api.example.com",
				hooksExecutionMode,
				plugins: [
					authPlugin({
						refresh: () => {
							accessToken = "new";
							return true;
						},
						tokenStore: { getAccessToken: () => accessToken },
					}),
					notifyPlugin({ notify }),
				],
			});

			const result = await client("/users");

			expect(result.error).toBeNull();
			expect(notify.error).not.toHaveBeenCalled();
		});

		test.each([
			{ name: "without refresh", refresh: undefined },
			{ name: "when refresh fails", refresh: () => false },
		])("shows one session message for a batch of failures, $name", async ({ refresh }) => {
			using ignoredMockFetch = createFetchMock();
			const notify = createNotifyAdapter();

			globalThis.fetch = vi.fn(() =>
				Promise.resolve(createMockErrorResponse({ message: "Unauthorized" }, 401))
			);

			const client = createFetchClient({
				baseURL: "https://api.example.com",
				dedupeStrategy: "none",
				hooksExecutionMode,
				plugins: [
					authPlugin({ authFailureDelay: 20, authFailureMessage: "Session expired", refresh }),
					notifyPlugin({ notify }),
				],
			});

			await Promise.all([client("/users/1"), client("/users/2")]);

			expect(notify.error.mock.calls).toEqual([["Session expired"]]);
		});

		test("shows the original error on exempt pages", async () => {
			using ignoredMockFetch = createFetchMock();
			vi.stubGlobal("location", { pathname: "/auth/signin" });
			const notify = createNotifyAdapter();

			const client = createFetchClient({
				baseURL: "https://api.example.com",
				hooksExecutionMode,
				plugins: [
					authPlugin({ routesToExemptFromAuthFailure: ["/auth/**"] }),
					notifyPlugin({ notify }),
				],
			});

			mockFetchError({ message: "Invalid credentials" }, 401);
			await client("/login");

			expect(notify.error.mock.calls).toEqual([["Invalid credentials"]]);
		});

		test("stays quiet when an exempt page has no session to send", async () => {
			using ignoredMockFetch = createFetchMock();
			const notify = createNotifyAdapter();

			const client = createFetchClient({
				baseURL: "https://api.example.com",
				hooksExecutionMode,
				plugins: [
					authPlugin({
						requireRefreshToken: true,
						skipAuthFailure: true,
						tokenStore: { getRefreshToken: () => null },
					}),
					notifyPlugin({ notify }),
				],
			});

			const result = await client("/users");

			expect(result.error?.name).toBe("AuthFailureError");
			expect(notify.error).not.toHaveBeenCalled();
		});

		test("still notifies errors auth does not handle", async () => {
			using ignoredMockFetch = createFetchMock();
			const notify = createNotifyAdapter();

			const client = createFetchClient({
				baseURL: "https://api.example.com",
				hooksExecutionMode,
				plugins: [authPlugin({ refresh: () => true }), notifyPlugin({ notify })],
			});

			mockFetchError({ message: "Server down" }, 500);
			await client("/users");

			expect(notify.error).toHaveBeenCalledWith("Server down");
		});
	}
);
