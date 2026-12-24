import type {
	DefaultCallApiContext,
	GetCallApiContext,
	PossibleHTTPError,
	RequestContext,
	ResponseErrorContext,
} from "@zayne-labs/callapi";
import { definePluginWithContext } from "@zayne-labs/callapi/utils";
import type { Awaitable, SatisfiesStrictOnValue } from "@zayne-labs/toolkit-type-helpers";
import { isBrowser } from "@/utils/common";
import { matchesSomeRoutePattern, type RoutePattern } from "@/utils/matchesRoutePattern";
import type { ResolvePluginContext } from "@/utils/types";
import { AuthFailureError } from "./error";
import {
	runRefresh,
	toFinalError,
	type PossibleError,
	type PossibleToken,
	type RefreshInfo,
} from "./utils";

export type AuthTokenStore = {
	/**
	 * Removes the stored session. Called as soon as the session can't be recovered, on every page,
	 * including the ones exempt from `onAuthFailure`
	 */
	clear?: () => Awaitable<void>;

	/**
	 * Returns the token added to each request, unless `tokenToAdd` picks the refresh token
	 */
	getAccessToken?: () => Awaitable<PossibleToken>;

	/**
	 * Returns the token passed to `refresh`. When it returns nothing, the session is treated as over
	 */
	getRefreshToken?: () => Awaitable<PossibleToken>;
};

/**
 * @description Types a token store defined outside `authPlugin`, so a misspelled method is an error
 */
export const defineTokenStore = <TTokenStore extends AuthTokenStore>(
	store: SatisfiesStrictOnValue<TTokenStore, AuthTokenStore>
) => store;

/**
 * How a refresh went. Return the CallApi result as it is, or a boolean when you don't have one
 */
export type RefreshResult = boolean | { error: PossibleError | null };

export type AuthPluginContext = Pick<DefaultCallApiContext, "ErrorData"> & {
	/**
	 * Your app's page routes, which type the `routesToExempt...` options
	 */
	PageRoute?: `/${string}`;
};

export type GetAuthPluginContext<
	TContext extends AuthPluginContext & Record<Exclude<keyof TContext, keyof AuthPluginContext>, never>,
> = TContext;

export type AuthFailureReason =
	"missing-refresh-token" | "refetch-limit-reached" | "refresh-failed" | "unauthorized";

export type AuthFailureContext = Pick<RequestContext, "options" | "request"> & {
	reason: AuthFailureReason;
};

export type AuthPluginOptions<TContext extends AuthPluginContext = AuthPluginContext> = {
	/**
	 * Delay in milliseconds before `onAuthFailure` is called
	 * @default 0
	 */
	authFailureDelay?: number;

	/**
	 * Message of the `AuthFailureError` returned when the session cannot be recovered
	 * @default "Session is missing or has expired"
	 */
	authFailureMessage?: string;

	/**
	 * Called once per batch of concurrent failures when the session cannot be recovered, e.g. to redirect to a sign-in page.
	 *
	 * Never called on the server.
	 */
	onAuthFailure?: (context: AuthFailureContext) => Awaitable<void>;

	/**
	 * Refreshes the session and stores the new tokens.
	 *
	 * Return the CallApi result of the refresh request, or `true` if it worked and `false` if the session is over.
	 *
	 * A result with a `4xx` error (except `408` and `429`) also ends the session. Any other error, such as a
	 * dropped connection, fails the request but keeps the session. Throwing the error does the same.
	 *
	 * Concurrent requests that fail together share a single refresh call.
	 */
	refresh?: (context: { refreshToken: PossibleToken }) => Awaitable<RefreshResult>;

	/**
	 * Fail the request before it is sent when `tokenStore.getRefreshToken` returns no token
	 * @default false
	 */
	requireRefreshToken?: boolean;

	/**
	 * Page routes on which `onAuthFailure` is not called and the request keeps its original error
	 */
	routesToExemptFromAuthFailure?: Array<
		RoutePattern<ResolvePluginContext<AuthPluginContext, TContext>["PageRoute"]>
	>;

	/**
	 * Page routes on which the plugin is turned off, as with `skip`
	 */
	routesToSkip?: Array<RoutePattern<ResolvePluginContext<AuthPluginContext, TContext>["PageRoute"]>>;

	/**
	 * Decides whether an HTTP error means the session needs refreshing, or is over when there is no `refresh`
	 * @default (error) => error.originalError.response.status === 401
	 */
	shouldRefresh?: (
		error: PossibleHTTPError<ResolvePluginContext<AuthPluginContext, TContext>["ErrorData"]>
	) => boolean;

	/**
	 * Turn the plugin off for a request, so no token is added and a `401` isn't refreshed
	 */
	skip?: boolean;

	/**
	 * Don't call `onAuthFailure` for a request, and keep its original error
	 */
	skipAuthFailure?: boolean;

	/**
	 * Where the plugin reads the tokens from, and how it clears them when the session is over.
	 *
	 * Without it, the plugin adds no auth header.
	 */
	tokenStore?: AuthTokenStore;

	/**
	 * Which `tokenStore` getter provides the token for the auth header
	 * @default "getAccessToken"
	 */
	tokenToAdd?: Exclude<keyof AuthTokenStore, "clear">;
};

export type AuthPluginMeta<TContext extends AuthPluginContext = AuthPluginContext> = {
	auth?: AuthPluginOptions<TContext> & {
		/**
		 * Set by the plugin when it handles an error, so other plugins can wait for how it ended.
		 *
		 * Resolves with the error that is left, or `null` when there is nothing to report
		 */
		readonly finalError?: Promise<PossibleError | null>;
	};
};

const defaultAuthFailureMessage = "Session is missing or has expired";

const defaultTokenToAdd = "getAccessToken" satisfies AuthPluginOptions["tokenToAdd"];

const defaultShouldRefresh = (error: PossibleHTTPError<unknown>) => {
	return error.originalError.response.status === 401;
};

export const authPlugin = <TContext extends AuthPluginContext = AuthPluginContext>(
	authOptions?: AuthPluginOptions<TContext>
) => {
	type AuthContext = GetCallApiContext<{ Meta: AuthPluginMeta<TContext> }>;

	const tokensUsedPerRequest = new WeakMap<object, PossibleToken>();

	const ongoingRefreshes = new Map<PossibleToken, Promise<boolean>>();

	let isAuthFailurePending = false;

	const getAuthMetaAndDerivatives = (ctx: RequestContext<AuthContext>) => {
		const authMeta: AuthPluginOptions<TContext> = {
			...authOptions,
			...ctx.options.meta?.auth,
		};

		const tokenToAdd = authMeta.tokenToAdd ?? defaultTokenToAdd;

		const shouldRefresh = authMeta.shouldRefresh ?? defaultShouldRefresh;

		const shouldSkipAuth = authMeta.skip === true || matchesSomeRoutePattern(authMeta.routesToSkip);

		const shouldSkipAuthFailure =
			authMeta.skipAuthFailure === true
			|| matchesSomeRoutePattern(authMeta.routesToExemptFromAuthFailure);

		const getSelectedToken = () => authMeta.tokenStore?.[tokenToAdd]?.();

		return {
			authMeta,
			getSelectedToken,
			shouldRefresh,
			shouldSkipAuth,
			shouldSkipAuthFailure,
		};
	};

	const clearSession = async (ctx: RequestContext<AuthContext>) => {
		const { authMeta, getSelectedToken } = getAuthMetaAndDerivatives(ctx);

		if (!authMeta.tokenStore?.clear) return;

		const isNewerSessionStored =
			tokensUsedPerRequest.has(ctx.options)
			&& (await getSelectedToken()) !== tokensUsedPerRequest.get(ctx.options);

		if (isNewerSessionStored) return;

		await authMeta.tokenStore.clear();
	};

	type FailureInfo = {
		ctx: RequestContext<AuthContext>;
		originalError?: Error;
		reason: AuthFailureReason;
	};

	const scheduleAuthFailure = (failure: FailureInfo) => {
		if (!isBrowser()) return;

		const { ctx, reason } = failure;

		const { authMeta } = getAuthMetaAndDerivatives(ctx);

		isAuthFailurePending = true;

		const reportAuthFailure = () => {
			isAuthFailurePending = false;

			void authMeta.onAuthFailure?.({
				options: ctx.options,
				reason,
				request: ctx.request,
			});
		};

		setTimeout(() => reportAuthFailure(), authMeta.authFailureDelay ?? 0);
	};

	const failAuth = async (failure: FailureInfo): Promise<never> => {
		const { ctx, originalError, reason } = failure;

		const { authMeta, shouldSkipAuthFailure } = getAuthMetaAndDerivatives(ctx);

		await clearSession(ctx);

		if (shouldSkipAuthFailure && originalError) {
			throw originalError;
		}

		const isSilent = shouldSkipAuthFailure || isAuthFailurePending;

		if (!isSilent) {
			scheduleAuthFailure(failure);
		}

		const message = authMeta.authFailureMessage ?? defaultAuthFailureMessage;

		throw new AuthFailureError(message, { isSilent, reason });
	};

	const refreshOnce = (refreshInfo: RefreshInfo) => {
		// == On the server, requests without a token could belong to different users
		if (!isBrowser() && refreshInfo.refreshToken == null) {
			return runRefresh(refreshInfo);
		}

		const ongoingRefresh = ongoingRefreshes.get(refreshInfo.refreshToken);

		if (ongoingRefresh) {
			return ongoingRefresh;
		}

		const removeOngoingRefresh = () => ongoingRefreshes.delete(refreshInfo.refreshToken);

		const newRefresh = runRefresh(refreshInfo).finally(() => removeOngoingRefresh());

		ongoingRefreshes.set(refreshInfo.refreshToken, newRefresh);

		return newRefresh;
	};

	const recoverSession = async (ctx: ResponseErrorContext<AuthContext>) => {
		const { authMeta, getSelectedToken } = getAuthMetaAndDerivatives(ctx);

		const { originalError } = ctx.error;

		if (!authMeta.refresh) {
			return failAuth({
				ctx,
				originalError,
				reason: "unauthorized",
			});
		}

		// == Only schedules the refetch; CallApi cancels it if this hook ends in an error
		const refetchResult = ctx.options.refetch();

		if (!refetchResult.willRefetch) {
			return failAuth({
				ctx,
				originalError,
				reason: "refetch-limit-reached",
			});
		}

		const currentToken = await getSelectedToken();

		const wasRefreshedByAnotherRequest =
			currentToken != null && currentToken !== tokensUsedPerRequest.get(ctx.options);

		if (wasRefreshedByAnotherRequest) return;

		const refreshToken = await authMeta.tokenStore?.getRefreshToken?.();

		if (authMeta.tokenStore?.getRefreshToken && refreshToken == null) {
			return failAuth({
				ctx,
				originalError,
				reason: "missing-refresh-token",
			});
		}

		const isRefreshed = await refreshOnce({ refresh: authMeta.refresh, refreshToken });

		if (!isRefreshed) {
			return failAuth({ ctx, originalError, reason: "refresh-failed" });
		}
	};

	const setFinalError = (ctx: RequestContext<AuthContext>, outcome: Promise<void>) => {
		const finalError = outcome.then(() => null).catch(toFinalError);

		ctx.options.meta = {
			...ctx.options.meta,
			auth: { ...ctx.options.meta?.auth, finalError },
		};
	};

	return definePluginWithContext<AuthContext>()({
		/* eslint-disable perfectionist/sort-objects -- Keep plugin metadata first */
		id: "auth",
		name: "Auth",
		version: "1.0.0",

		hooks: {
			/* eslint-enable perfectionist/sort-objects -- Keep plugin metadata first */
			onRequest: async (ctx) => {
				const { authMeta, getSelectedToken, shouldSkipAuth } = getAuthMetaAndDerivatives(ctx);

				if (shouldSkipAuth) return;

				const isRefreshTokenMissing =
					authMeta.requireRefreshToken === true
					&& authMeta.tokenStore?.getRefreshToken !== undefined
					&& (await authMeta.tokenStore.getRefreshToken()) == null;

				if (isRefreshTokenMissing) {
					const failure = failAuth({ ctx, reason: "missing-refresh-token" });

					setFinalError(ctx, failure);

					return failure;
				}

				const token = await getSelectedToken();

				tokensUsedPerRequest.set(ctx.options, token);

				if (token == null) return;

				ctx.options.auth = token;
			},

			// NOTE: Must stay synchronous up to `setFinalError`, since CallApi starts `onError` right after this hook
			onResponseError: (ctx) => {
				const { shouldRefresh, shouldSkipAuth } = getAuthMetaAndDerivatives(ctx);

				if (shouldSkipAuth || !shouldRefresh(ctx.error)) return;

				const recovery = recoverSession(ctx);

				setFinalError(ctx, recovery);

				return recovery;
			},
		},
	});
};
