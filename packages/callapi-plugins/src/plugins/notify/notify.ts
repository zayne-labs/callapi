import type {
	DefaultCallApiContext,
	ErrorContext,
	GetCallApiContext,
	RequestContext,
	SuccessContext,
} from "@zayne-labs/callapi";
import { definePluginWithContext } from "@zayne-labs/callapi/utils";
import { isBrowser } from "@/utils/common";
import { matchesSomeRoutePattern, type RoutePattern } from "@/utils/matchesRoutePattern";
import type { ResolvePluginContext } from "@/utils/types";
import type { AuthPluginMeta } from "../auth";
import {
	defaultGetErrorMessages,
	defaultGetSuccessMessage,
	getToggle,
	resolveMessages,
	type MessageOption,
	type PossibleError,
} from "./utils";

export type NotifyAdapter = {
	/**
	 * Shows an error message
	 */
	error: (message: string) => void;

	/**
	 * Shows a success message
	 */
	success: (message: string) => void;
};

export type NotifyToggles = {
	/**
	 * Show error messages
	 * @default true
	 */
	error?: boolean;

	/**
	 * Sets `error` and `success` together. Either one takes priority over it when set
	 */
	errorAndSuccess?: boolean;

	/**
	 * Show success messages
	 * @default false
	 */
	success?: boolean;
};

export type NotifyPluginContext = Pick<DefaultCallApiContext, "Data" | "ErrorData"> & {
	/**
	 * Your app's page routes, which type `routesInclude` and `routesExclude`
	 */
	PageRoute?: `/${string}`;

	/**
	 * Your API routes, which type `endpoints` in `endpointsToSkip`
	 */
	RouteKey?: string;
};

export type GetNotifyPluginContext<
	TContext extends NotifyPluginContext
		& Record<Exclude<keyof TContext, keyof NotifyPluginContext>, never>,
> = TContext;

export type NotifyPluginOptions<TContext extends NotifyPluginContext = NotifyPluginContext> =
	NotifyToggles & {
		/**
		 * Endpoints that show no message
		 */
		endpointsToSkip?: Array<{
			/**
			 * URLs as passed to the request, including any method prefix, e.g. `"@get/auth/session"`
			 */
			endpoints: Array<ResolvePluginContext<NotifyPluginContext, TContext>["RouteKey"]>;

			/**
			 * Which messages to skip
			 */
			on: keyof NotifyToggles;

			/**
			 * Page routes on which the messages are still shown
			 */
			routesExclude?: Array<
				RoutePattern<ResolvePluginContext<NotifyPluginContext, TContext>["PageRoute"]>
			>;

			/**
			 * Only skip the messages on these page routes. Applies to every page by default
			 */
			routesInclude?: Array<
				RoutePattern<ResolvePluginContext<NotifyPluginContext, TContext>["PageRoute"]>
			>;
		}>;

		/**
		 * What to show for an error, as text or a function of the error
		 * @default Values of `errorData.errors` for HTTP errors, otherwise `error.message`
		 */
		errorMessage?: MessageOption<
			PossibleError<ResolvePluginContext<NotifyPluginContext, TContext>["ErrorData"]>
		>;

		/**
		 * Names of errors that show no message, e.g. `"AbortError"`
		 */
		errorsToSkip?: Array<PossibleError<unknown>["name"]>;

		/**
		 * Return `true` to show no message for an error
		 */
		errorsToSkipCondition?: (
			error: PossibleError<ResolvePluginContext<NotifyPluginContext, TContext>["ErrorData"]>,
			context: Pick<RequestContext, "options" | "request">
		) => boolean | undefined;

		/**
		 * Functions that show the messages, e.g. `{ error: toast.error, success: toast.success }`.
		 *
		 * Nothing is shown without it.
		 */
		notify?: NotifyAdapter;

		/**
		 * What to show for a successful response, as text or a function of the data
		 * @default `data.message` when it is a string
		 */
		successMessage?: MessageOption<ResolvePluginContext<NotifyPluginContext, TContext>["Data"]>;
	};

export type NotifyPluginMeta<TContext extends NotifyPluginContext = NotifyPluginContext> = {
	notify?: NotifyPluginOptions<TContext>;
};

export const notifyPlugin = <TContext extends NotifyPluginContext = NotifyPluginContext>(
	notifyOptions?: NotifyPluginOptions<TContext>
) => {
	type NotifyContext = GetCallApiContext<{
		Meta: AuthPluginMeta & NotifyPluginMeta<TContext>;
	}>;

	const getNotifyMetaAndDerivatives = (ctx: RequestContext<NotifyContext>, type: "error" | "success") => {
		type EndpointToSkip = NonNullable<NotifyPluginOptions<TContext>["endpointsToSkip"]>[number];
		const requestNotifyMeta = ctx.options.meta?.notify;

		const notifyMeta: NotifyPluginOptions<TContext> = {
			...notifyOptions,
			...requestNotifyMeta,
		};

		const isEnabled =
			getToggle(requestNotifyMeta, type) ?? getToggle(notifyOptions, type) ?? type === "error";

		const isMatchingEntry = (entry: EndpointToSkip) => {
			const isMatchingType = entry.on === type || entry.on === "errorAndSuccess";

			const isMatchingEndpoint = entry.endpoints.some((endpoint) => endpoint === ctx.options.initURL);

			const isRouteIncluded = !entry.routesInclude || matchesSomeRoutePattern(entry.routesInclude);

			const isRouteExcluded = matchesSomeRoutePattern(entry.routesExclude);

			return isMatchingType && isMatchingEndpoint && isRouteIncluded && !isRouteExcluded;
		};

		const isEndpointSkipped =
			notifyMeta.endpointsToSkip?.some((entry) => isMatchingEntry(entry)) ?? false;

		const shouldSkipNotification = !isBrowser() || !isEnabled || isEndpointSkipped;

		return {
			notifyMeta,
			shouldSkipNotification,
		};
	};

	return definePluginWithContext<NotifyContext>()({
		/* eslint-disable perfectionist/sort-objects -- Keep plugin metadata first */
		id: "notify",
		name: "Notify",
		version: "1.0.0",

		hooks: {
			/* eslint-enable perfectionist/sort-objects -- Keep plugin metadata first */
			onError: async (ctx: ErrorContext<NotifyContext>) => {
				const { notifyMeta, shouldSkipNotification } = getNotifyMetaAndDerivatives(ctx, "error");

				if (shouldSkipNotification || !notifyMeta.notify) return;

				const authFinalError = ctx.options.meta?.auth?.finalError;

				const error = authFinalError ? await authFinalError : ctx.error;

				const shouldSkipError =
					!error
					|| notifyMeta.errorsToSkip?.includes(error.name) === true
					|| notifyMeta.errorsToSkipCondition?.(error, ctx) === true;

				if (shouldSkipError) return;

				const messages = resolveMessages(notifyMeta.errorMessage ?? defaultGetErrorMessages, error);

				for (const message of messages) {
					message && notifyMeta.notify.error(message);
				}
			},

			onSuccess: (ctx: SuccessContext<NotifyContext>) => {
				const { notifyMeta, shouldSkipNotification } = getNotifyMetaAndDerivatives(ctx, "success");

				if (shouldSkipNotification || !notifyMeta.notify) return;

				const messages = resolveMessages(
					notifyMeta.successMessage ?? defaultGetSuccessMessage,
					ctx.data
				);

				for (const message of messages) {
					message && notifyMeta.notify.success(message);
				}
			},
		},
	});
};
