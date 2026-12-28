import { expect, expectTypeOf, test, vi } from "vitest";
import {
	createFetchClient,
	type CallApiPlugin,
	type Middleware,
	type NextOptions,
	type RequestStreamContext,
} from "../../src";
import { defineMiddleware, definePlugin } from "../../src/utils/external";
import {
	createFetchMock,
	createMockErrorResponse,
	createMockResponse,
	mockFetchSuccess,
} from "../test-setup/fetch-mock";
import { mockUser } from "../test-setup/fixtures";

test("next({ fetch }) swaps fetch without skipping inner middleware", async () => {
	const order: string[] = [];

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		customFetchImpl: () => {
			order.push("customFetchImpl");
			return createMockResponse(mockUser);
		},
		middlewares: [
			(ctx) => {
				order.push("base");
				return ctx.next();
			},
		],
	});

	await client("/users/1", {
		middlewares: ({ baseMiddlewares }) => [
			(ctx) =>
				ctx.next({
					fetch: () => {
						order.push("override");
						return createMockResponse(mockUser);
					},
				}),
			...baseMiddlewares,
		],
	});

	expect(order).toEqual(["base", "override"]);
});

test("next({ init }) merges over the current init, and headers replace the current ones", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [(ctx) => ctx.next({ init: { headers: { "X-Test": "1" } } })],
	});

	await client("/users", { auth: "my-token", body: { name: "John" }, method: "POST" });

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({ headers: { "X-Test": "1" }, method: "POST" })
	);
});

test("next({ init }) passes the current headers to a headers function", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [
			(ctx) => ctx.next({ init: { headers: new Headers({ "X-Trace": "1" }) } }),
			(ctx) =>
				ctx.next({
					init: { headers: ({ currentHeaders }) => ({ ...currentHeaders, "X-Test": "1" }) },
				}),
		],
	});

	await client("/users", { auth: "my-token" });

	expect(mockFetch.mock.calls[0]?.[1]?.headers).toEqual({ "X-Test": "1", "x-trace": "1" });

	mockFetchSuccess(mockUser);

	await client("/users", {
		auth: "my-token",
		headers: { "X-Keep": "1" },
		middlewares: [
			(ctx) =>
				ctx.next({
					init: {
						headers: ({ currentHeaders }) => {
							const { Authorization: ignoredAuthorization, ...otherHeaders } = currentHeaders;
							return { ...otherHeaders, "X-Test": "1" };
						},
					},
				}),
		],
	});

	expect(mockFetch.mock.calls[1]?.[1]?.headers).toEqual({ "X-Keep": "1", "X-Test": "1" });
});

const baseURL = "https://api.example.com";
const track = (order: string[], name: string) =>
	defineMiddleware((ctx) => {
		order.push(name);
		return ctx.next();
	});

test("arrays run top to bottom at every level", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));
	const order: string[] = [];
	const plugin = (id: string) =>
		definePlugin({ id, name: id, middlewares: [track(order, `${id}-a`), track(order, `${id}-b`)] });
	const client = createFetchClient({
		baseURL,
		middlewares: [track(order, "base-a"), track(order, "base-b")],
		plugins: [plugin("p1"), plugin("p2")],
	});
	await client("/x", {
		middlewares: ({ baseMiddlewares }) => [
			track(order, "req-a"),
			track(order, "req-b"),
			...baseMiddlewares,
		],
	});
	expect(order).toEqual(["req-a", "req-b", "base-a", "base-b", "p1-a", "p1-b", "p2-a", "p2-b"]);
});

test("a request can replace, drop or clear the base middlewares", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse(mockUser)));

	const order: string[] = [];
	const first = track(order, "first");
	const second = track(order, "second");
	const plugin = definePlugin({ id: "plugin", middlewares: [track(order, "plugin")], name: "Plugin" });

	const client = createFetchClient({ baseURL, middlewares: [first, second], plugins: [plugin] });

	const getOrderFor = async (config: Parameters<typeof client>[1]) => {
		order.length = 0;
		await client("/x", config);

		return [...order];
	};

	expect(await getOrderFor({})).toEqual(["first", "second", "plugin"]);
	expect(await getOrderFor({ middlewares: [track(order, "request")] })).toEqual(["request", "plugin"]);
	expect(await getOrderFor({ middlewares: [] })).toEqual(["plugin"]);
	expect(
		await getOrderFor({
			middlewares: ({ baseMiddlewares }) => baseMiddlewares.filter((item) => item !== first),
		})
	).toEqual(["second", "plugin"]);
});

test("next can be called twice", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse(mockUser)));
	const client = createFetchClient({
		baseURL,
		middlewares: [
			async (ctx) => {
				await ctx.next();
				return ctx.next({ init: { method: "PUT" } });
			},
		],
	});
	const { data } = await client("/x");
	expect(data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledTimes(2);
});

test("outermost fetch wins", async () => {
	const swap = (name: string) =>
		defineMiddleware((ctx) => ctx.next({ fetch: () => createMockResponse({ name }) }));
	const client = createFetchClient({ baseURL, middlewares: [swap("base")] });
	const { data } = await client("/x", { middlewares: [swap("request")] });
	expect(data).toEqual({ name: "request" });
});

test("next({ init }) keeps the request with onRequestStream", async () => {
	let received: Request | undefined;
	const client = createFetchClient({
		baseURL,
		customFetchImpl: (input, init) => {
			received = new Request(input, init);
			return createMockResponse({});
		},
		middlewares: [(ctx) => ctx.next({ init: { headers: { "X-Test": "1" } } })],
	});
	const events = vi.fn();
	const { error } = await client("/x", { body: "hello", method: "POST", onRequestStream: events });
	expect(error).toBeNull();
	expect(received?.method).toBe("POST");
	expect(received?.headers.get("x-test")).toBe("1");
	expect(await received?.text()).toBe("hello");
	expect(events).toHaveBeenCalled();
});

test("next() can be called twice with onRequestStream", async () => {
	const bodies: string[] = [];
	const client = createFetchClient({
		baseURL,
		customFetchImpl: async (input, init) => {
			bodies.push(await new Request(input, init).text());
			return createMockResponse({});
		},
		middlewares: [
			async (ctx) => {
				await ctx.next();
				return ctx.next();
			},
		],
	});
	const events = vi.fn<(context: RequestStreamContext) => void>();
	const { error } = await client("/x", { body: "hello", method: "POST", onRequestStream: events });
	expect(error).toBeNull();
	expect(bodies).toEqual(["hello", "hello"]);
	expect(events.mock.calls.filter(([{ event }]) => event.progress === 100)).toHaveLength(2);
});

test("middlewares and fetch get the same init with onRequestStream", async () => {
	const inits: Array<RequestInit | undefined> = [];
	const client = createFetchClient({
		baseURL,
		customFetchImpl: (_input, init) => {
			inits.push(init);
			return createMockResponse({});
		},
		middlewares: [
			(ctx) => ctx.next({ init: { next: { revalidate: 60 } } as RequestInit }),
			(ctx) => {
				inits.push(ctx.init);
				return ctx.next();
			},
		],
	});
	await client("/x", { body: "hello", method: "POST", onRequestStream: () => {} });
	expect(inits[0]).toMatchObject({ body: "hello", method: "POST", next: { revalidate: 60 } });
	expect(inits[1]).toMatchObject({ method: "POST", next: { revalidate: 60 } });
	expect(inits[1]?.body).toBeInstanceOf(ReadableStream);
});

test("onRequestStream tracks a body replaced by a middleware", async () => {
	let received: string | undefined;
	const client = createFetchClient({
		baseURL,
		customFetchImpl: async (input, init) => {
			received = await new Request(input, init).text();
			return createMockResponse({});
		},
		middlewares: [(ctx) => ctx.next({ init: { body: "a longer body" } })],
	});
	const events = vi.fn<(context: RequestStreamContext) => void>();
	await client("/x", { body: "hello", method: "POST", onRequestStream: events });
	expect(received).toBe("a longer body");
	expect(events.mock.lastCall?.[0].event).toMatchObject({ progress: 100, totalBytes: 13 });
});

test("onRequestStream keeps FormData readable by the server", async () => {
	let received: FormData | undefined;
	const client = createFetchClient({
		baseURL,
		customFetchImpl: async (input, init) => {
			received = await new Request(input, init).formData();
			return createMockResponse({});
		},
	});
	const body = new FormData();
	body.append("name", "John");
	body.append("file", new File(["content"], "a.txt"));
	const { error } = await client("/x", { body, method: "POST", onRequestStream: () => {} });
	expect(error).toBeNull();
	expect(received?.get("name")).toBe("John");
	expect(await (received?.get("file") as File).text()).toBe("content");
});

test("runs once per attempt with retries and refetch", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockErrorResponse({}, { status: 500 })));
	const middleware = vi.fn<Middleware>((ctx) => ctx.next());
	const client = createFetchClient({ baseURL, middlewares: [middleware] });
	await client("/x", { retryAttempts: 2, retryDelay: 1, retryStatusCodes: [500] });
	expect(mockFetch).toHaveBeenCalledTimes(3);
	expect(middleware).toHaveBeenCalledTimes(3);
	middleware.mockClear();
	let done = false;
	await client("/x", {
		onError: ({ options }) => {
			if (done) return;
			done = true;
			options.refetch();
		},
	});
	expect(middleware).toHaveBeenCalledTimes(2);
});

test("types", () => {
	createFetchClient({
		middlewares: [
			(ctx) => {
				expectTypeOf(ctx.next).parameter(0).toEqualTypeOf<NextOptions | undefined>();
				return ctx.next();
			},
		],
	});
	// @ts-expect-error old option is gone
	createFetchClient({ fetchMiddleware: () => () => new Response() });
	definePlugin({
		id: "x",
		name: "x",
		middlewares: ({ options }) => [
			(ctx) => {
				expectTypeOf(options.timeout).toEqualTypeOf<number | undefined>();
				return ctx.next();
			},
		],
	});
});

test("plugin setup gets the resolved middlewares when a request passes a function", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));

	const baseMiddleware: Middleware = (ctx) => ctx.next();
	const requestMiddleware: Middleware = (ctx) => ctx.next();
	const setup = vi.fn<NonNullable<CallApiPlugin["setup"]>>();

	const client = createFetchClient({
		baseURL,
		middlewares: [baseMiddleware],
		plugins: [{ id: "setup-spy", name: "Setup Spy", setup }],
	});

	await client("/x", {
		middlewares: ({ baseMiddlewares }) => [requestMiddleware, ...baseMiddlewares],
	});

	expect(setup.mock.calls[0]?.[0].options.middlewares).toEqual([requestMiddleware, baseMiddleware]);
});

test("undefined keeps the base plugins and middlewares, and an empty array drops them", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockResponse(mockUser)));

	const baseMiddleware = vi.fn<Middleware>((ctx) => ctx.next());
	const setup = vi.fn<NonNullable<CallApiPlugin["setup"]>>();

	const client = createFetchClient({
		baseURL,
		middlewares: [baseMiddleware],
		plugins: [{ id: "setup-spy", name: "Setup Spy", setup }],
	});

	await client("/x", { middlewares: undefined, plugins: undefined });

	expect(baseMiddleware).toHaveBeenCalledTimes(1);
	expect(setup).toHaveBeenCalledTimes(1);

	await client("/x", { middlewares: [], plugins: [] });

	expect(baseMiddleware).toHaveBeenCalledTimes(1);
	expect(setup).toHaveBeenCalledTimes(1);
});
