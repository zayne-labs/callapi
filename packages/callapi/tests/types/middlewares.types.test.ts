import { expect, expectTypeOf, test } from "vitest";
import { createFetchClient, type GetCallApiContext } from "../../src";
import { defineMiddlewareWithContext, definePlugin, extraOptionsHelper } from "../../src/utils/external";
import { createFetchMock, createMockResponse } from "../test-setup/fetch-mock";

type TenantContext = GetCallApiContext<{ InferredExtraOptions: { tenant?: string } }>;

const tenantMiddleware = defineMiddlewareWithContext<TenantContext>()(({ next, options }) => {
	expectTypeOf(options.tenant).toEqualTypeOf<string | undefined>();

	return next({ init: { headers: { "X-Tenant": options.tenant ?? "none" } } });
});

const tracePlugin = definePlugin({
	extraOptionsDef: extraOptionsHelper<{ trace?: number }>(),
	id: "trace",
	name: "Trace",
});

test("Middleware types - defined options are accepted on the client and its requests", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse({})));

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [tenantMiddleware],
		tenant: "base",
	});

	await client("/a");
	await client("/a", { tenant: "request" });
	// @ts-expect-error -- tenant must be a string
	await client("/a", { tenant: 1 });

	const sentHeaders = mockFetch.mock.calls.map(([, init]) => (init as RequestInit).headers);

	expect(sentHeaders.slice(0, 2)).toEqual([{ "X-Tenant": "base" }, { "X-Tenant": "request" }]);
});

test("Middleware types - inline middleware sees plugin options", () => {
	createFetchClient({
		middlewares: [
			tenantMiddleware,
			({ next, options }) => {
				expectTypeOf(options.trace).toEqualTypeOf<number | undefined>();

				return next();
			},
		],
		plugins: [tracePlugin],
	});
});

test("Middleware types - a single request can add options with its own middleware", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse({})));

	const regionMiddleware = defineMiddlewareWithContext<
		GetCallApiContext<{ InferredExtraOptions: { region?: "eu" | "us" } }>
	>()(({ next }) => next());

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [tenantMiddleware],
		plugins: [tracePlugin],
	});

	await client("/a", { middlewares: [regionMiddleware], region: "eu", tenant: "a", trace: 1 });
	// @ts-expect-error -- region must be "eu" or "us"
	await client("/a", { middlewares: [regionMiddleware], region: "asia" });
	// @ts-expect-error -- region needs its middleware
	await client("/a", { region: "eu" });

	await client("/a", {
		middlewares: [
			({ next, options }) => {
				expectTypeOf(options.tenant).toEqualTypeOf<string | undefined>();
				expectTypeOf(options.trace).toEqualTypeOf<number | undefined>();

				return next();
			},
		],
	});

	await client("/a", {
		middlewares: ({ baseMiddlewares }) => [regionMiddleware, ...baseMiddlewares],
		region: "us",
		tenant: "a",
	});

	await client("/a", {
		middlewares: ({ baseMiddlewares }) => [
			({ next, options }) => {
				expectTypeOf(options.tenant).toEqualTypeOf<string | undefined>();
				expectTypeOf(options.trace).toEqualTypeOf<number | undefined>();

				return next();
			},
			...baseMiddlewares,
		],
	});

	// @ts-expect-error -- the function must return middlewares
	await client("/a", { middlewares: () => ["not a middleware"] }).catch(() => {});

	expect(mockFetch).toHaveBeenCalledTimes(6);
});
