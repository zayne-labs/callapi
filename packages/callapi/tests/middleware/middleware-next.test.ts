import { expect, expectTypeOf, test, vi } from "vitest";
import { createFetchClient, type CallApiPlugin, type Middleware, type NextOptions } from "../../src";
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
			({ next }) => {
				order.push("base");
				return next();
			},
		],
	});

	await client("/users/1", {
		middlewares: ({ baseMiddlewares }) => [
			({ next }) =>
				next({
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

test("next({ init }) merges over the current init", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createFetchClient({
		baseURL: "https://api.example.com",
		middlewares: [({ next }) => next({ init: { headers: { "X-Test": "1" } } })],
	});

	await client("/users", { body: { name: "John" }, method: "POST" });

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({ headers: { "X-Test": "1" }, method: "POST" })
	);
});

const baseURL = "https://api.example.com";
const track = (order: string[], name: string) =>
	defineMiddleware(({ next }) => {
		order.push(name);
		return next();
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
	expect(order).toEqual(["req-a", "req-b", "base-a", "base-b", "p2-a", "p2-b", "p1-a", "p1-b"]);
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
			async ({ next }) => {
				await next();
				return next({ init: { method: "PUT" } });
			},
		],
	});
	const { data } = await client("/x");
	expect(data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledTimes(2);
});

test("outermost fetch wins", async () => {
	const swap = (name: string) =>
		defineMiddleware(({ next }) => next({ fetch: () => createMockResponse({ name }) }));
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
		middlewares: [({ next }) => next({ init: { headers: { "X-Test": "1" } } })],
	});
	const events = vi.fn();
	const { error } = await client("/x", { body: "hello", method: "POST", onRequestStream: events });
	expect(error).toBeNull();
	expect(received?.method).toBe("POST");
	expect(received?.headers.get("x-test")).toBe("1");
	expect(await received?.text()).toBe("hello");
	expect(events).toHaveBeenCalled();
});

test("runs once per attempt with retries and refetch", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockImplementation(() => Promise.resolve(createMockErrorResponse({}, { status: 500 })));
	const middleware = vi.fn<Middleware>(({ next }) => next());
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
			({ next }) => {
				expectTypeOf(options.timeout).toEqualTypeOf<number | undefined>();
				return next();
			},
		],
	});
});

test("plugin setup gets the resolved middlewares when a request passes a function", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValue(createMockResponse(mockUser));

	const baseMiddleware: Middleware = ({ next }) => next();
	const requestMiddleware: Middleware = ({ next }) => next();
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

	const baseMiddleware = vi.fn<Middleware>(({ next }) => next());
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
