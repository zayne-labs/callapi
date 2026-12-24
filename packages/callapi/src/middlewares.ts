import type { RequestContext } from "./hooks";
import type { CallApiContext, InferExtraOptionsFromTag } from "./types/callapi-context";
import type { DefaultCallApiContext } from "./types/default-types";
import type { Awaitable, UnionToIntersection, UnmaskType } from "./types/type-helpers";

type FetchInput = UnmaskType<string | Request | URL>;

export type FetchImpl = UnmaskType<(input: FetchInput, init?: RequestInit) => Awaitable<Response>>;

export type NextOptions = {
	/**
	 * Fetch implementation to use for this request, instead of `customFetchImpl` or the global fetch.
	 *
	 * If several middlewares set one, the outermost wins.
	 */
	fetch?: FetchImpl;
	/**
	 * Changes to shallow-merge over the current `init`
	 */
	init?: RequestInit;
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

type InferMiddlewareExtraOptions<TMiddleware> =
	TMiddleware extends unknown ? InferExtraOptionsFromTag<TMiddleware> : never;

export type InferMiddlewareArrayExtraOptions<TMiddlewareArray extends readonly unknown[]> =
	UnionToIntersection<
		TMiddlewareArray extends unknown ? InferMiddlewareExtraOptions<TMiddlewareArray[number]> : never
	>;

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
	 *   async ({ next }) => {
	 *     if (!navigator.onLine) {
	 *       return Response.json({ message: "You are offline" }, { status: 503 });
	 *     }
	 *
	 *     return next();
	 *   },
	 * ]
	 * ```
	 */
	middlewares?: Array<Middleware<TCallApiContext>>;
}

const mergeInit = (init: RequestInit | undefined, changes: RequestInit | undefined) => {
	if (!changes) {
		return init;
	}

	// == `init` is a Request when `onRequestStream` is used, and spreading a Request copies nothing
	if (init instanceof Request) {
		return new Request(init, changes);
	}

	return {
		...init,
		...changes,
	};
};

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

			return resolvedFetchImpl(input, init);
		}

		const next: MiddlewareContext["next"] = async (nextOptions = {}) => {
			return runMiddleware({
				// == The first one set wins, so a request's middleware can override a plugin's fetch
				fetchOverride: fetchOverride ?? nextOptions.fetch,
				index: index + 1,
				init: mergeInit(init, nextOptions.init),
				input: nextOptions.input ?? input,
			});
		};

		return currentMiddleware({ ...requestContext, init, input, next });
	};

	const resolvedFetchImpl: FetchImpl = (input, init) => runMiddleware({ index: 0, init, input });

	return resolvedFetchImpl;
};
