import { expect, expectTypeOf, test } from "vitest";
import { createFetchClient, type GetCallApiContext } from "../../src";
import { defineMiddleware, definePluginWithContext } from "../../src/utils/external";
import { createFetchMock, createMockResponse } from "../test-setup/fetch-mock";

type TenantContext = GetCallApiContext<{ InferredExtraOptions: { tenant?: string } }>;

const tenantPlugin = definePluginWithContext<TenantContext>()({
	id: "tenant",
	middlewares: [
		(ctx) => {
			expectTypeOf(ctx.options.tenant).toEqualTypeOf<string | undefined>();

			return ctx.next({ init: { headers: { "X-Tenant": ctx.options.tenant ?? "none" } } });
		},
	],
	name: "Tenant",
});

const passThrough = defineMiddleware((ctx) => ctx.next());

test("Middleware types - a plugin's middleware can read the plugin's options", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse({})));

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		plugins: [tenantPlugin],
		tenant: "base",
	});

	await client("/a");
	await client("/a", { tenant: "request" });
	// @ts-expect-error -- tenant must be a string
	await client("/a", { tenant: 1 });

	const sentHeaders = mockFetch.mock.calls.map(([, init]) => (init as RequestInit).headers);

	expect(sentHeaders.slice(0, 2)).toEqual([{ "X-Tenant": "base" }, { "X-Tenant": "request" }]);
});

test("Middleware types - inline middlewares see plugin options", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse({})));

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [
			passThrough,
			(ctx) => {
				expectTypeOf(ctx.options.tenant).toEqualTypeOf<string | undefined>();

				return ctx.next();
			},
		],
		plugins: [tenantPlugin],
	});

	await client("/a", {
		middlewares: [
			passThrough,
			(ctx) => {
				expectTypeOf(ctx.options.tenant).toEqualTypeOf<string | undefined>();

				return ctx.next();
			},
		],
	});

	await client("/a", {
		middlewares: ({ baseMiddlewares }) => [
			(ctx) => {
				expectTypeOf(ctx.options.tenant).toEqualTypeOf<string | undefined>();

				return ctx.next();
			},
			...baseMiddlewares.filter((middleware) => middleware !== passThrough),
		],
	});

	// @ts-expect-error -- the function must return middlewares
	await client("/a", { middlewares: () => ["not a middleware"] }).catch(() => {});

	expect(mockFetch).toHaveBeenCalledTimes(2);
});
