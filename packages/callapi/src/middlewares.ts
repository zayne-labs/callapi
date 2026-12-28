import type { RequestContext } from "./hooks";
import { toStreamableRequest } from "./stream";
import type { CallApiContext } from "./types/callapi-context";
import type { HeadersOption } from "./types/conditional-types";
import type { DefaultCallApiContext } from "./types/default-types";
import type { Awaitable, UnmaskType } from "./types/type-helpers";
import { objectifyHeaders } from "./utils/external/headers";
import { isFunction } from "./utils/guards";

type FetchInput = UnmaskType<string | Request | URL>;

export type FetchImpl = UnmaskType<(input: FetchInput, init?: RequestInit) => Awaitable<Response>>;

export type NextOptions = {
	/**
	 * Fetch implementation to use for this request, instead of `customFetchImpl` or the global fetch.
	 *
	 * If several middlewares set one, the first one listed wins.
	 */
	fetch?: FetchImpl;
	/**
	 * Changes to shallow-merge over the current `init`.
	 *
	 * `headers` replaces all current headers. To keep them, pass a function, for example `headers: ({ currentHeaders }) => ({ ...currentHeaders, "X-Trace": "1" })`.
	 *
	 * `currentHeaders` is a plain object. Headers an earlier middleware passed as a `Headers` instance have lowercase names.
	 */
	init?: Omit<RequestInit, "headers"> & {
		headers?: HeadersOption | ((context: { currentHeaders: Record<string, string> }) => HeadersOption);
	};
	/**
	 * Replaces the current `input`
	 */
	input?: FetchInput;
};

export type MiddlewareContext<TCallApiContext extends CallApiContext = DefaultCallApiContext> =
	RequestContext<TCallApiContext> & {
		init: RequestInit | undefined;
		input: FetchInput;
		/**
		 * Runs the rest of the chain, ending with fetch
		 */
		next: (options?: NextOptions) => Promise<Response>;
	};

export type Middleware<TCallApiContext extends CallApiContext = DefaultCallApiContext> = (
	context: MiddlewareContext<TCallApiContext>
) => Awaitable<Response>;

export interface MiddlewareOptions<
	TCallApiContext extends NoInfer<CallApiContext> = DefaultCallApiContext,
> {
	/**
	 * Functions that wrap the fetch call, to cache, log, short-circuit or change requests.
	 *
	 * The first item in the array runs first, and plugin middlewares run after these.
	 *
	 * @example
	 * ```ts
	 * middlewares: [
	 *   async (ctx) => {
	 *     if (!navigator.onLine) {
	 *       return Response.json({ message: "You are offline" }, { status: 503 });
	 *     }
	 *
	 *     return ctx.next();
	 *   },
	 * ]
	 * ```
	 */
	middlewares?: Array<Middleware<TCallApiContext>>;
}

export const composeMiddlewares = (context: {
	fetchImpl: FetchImpl;
	middlewares: Middleware[];
	requestContext: RequestContext;
}) => {
	type MiddlewareRunContext = {
		fetchOverride?: FetchImpl;
		index: number;
		init: RequestInit | undefined;
		input: FetchInput;
	};

	const { fetchImpl, middlewares, requestContext } = context;

	const runMiddleware = (runContext: MiddlewareRunContext): Awaitable<Response> => {
		const { fetchOverride, index, init, input } = runContext;

		const currentMiddleware = middlewares[index];

		if (!currentMiddleware) {
			const resolvedFetchImpl = fetchOverride ?? fetchImpl;

			// == Built last, so middlewares get the original body, and each `next()` call sends a new stream
			const responsePromise = resolvedFetchImpl(
				input,
				toStreamableRequest({ ...requestContext, init })
			);

			return responsePromise;
		}

		const next: MiddlewareContext["next"] = async (nextOptions = {}) => {
			const { headers, ...restOfInitChanges } = nextOptions.init ?? {};

			const resolvedHeaders =
				isFunction(headers) ? headers({ currentHeaders: objectifyHeaders(init?.headers) }) : headers;

			return runMiddleware({
				// == The first one set wins, so a request's middleware can override a plugin's fetch
				fetchOverride: fetchOverride ?? nextOptions.fetch,
				index: index + 1,
				init:
					nextOptions.init ?
						{
							...init,
							...restOfInitChanges,
							...(resolvedHeaders && { headers: objectifyHeaders(resolvedHeaders) }),
						}
					:	init,
				input: nextOptions.input ?? input,
			});
		};

		return currentMiddleware({
			...requestContext,
			init,
			input,
			next,
		});
	};

	const resolvedFetchImpl: FetchImpl = (input, init) => runMiddleware({ index: 0, init, input });

	return resolvedFetchImpl;
};
