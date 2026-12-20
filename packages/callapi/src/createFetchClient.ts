import { extraOptionDefaults } from "./constants";
import { createDedupeManager, type GlobalRequestInfoCache, type RequestInfoCache } from "./dedupe";
import {
	executeHooks,
	executeHooksInCatchBlock,
	type CallApiExtraOptionsForHooks,
	type CallApiRequestOptionsForHooks,
	type ErrorContext,
	type ExecuteHookInfo,
	type RequestContext,
	type ResponseContext,
	type SuccessContext,
} from "./hooks";
import { initializePluginsAndHooks, type CallApiPlugin } from "./plugins";
import { createRefetchManager } from "./refetch";
import {
	resolveErrorResult,
	resolveResponseData,
	resolveSuccessResult,
	type GetResponseType,
	type ResponseTypeType,
	type ResultModeType,
} from "./result";
import { createRetryManager, type CallApiLooseImpl } from "./retry";
import type {
	CallApiContext,
	ResolveBaseCallApiContext,
	ResolveCallApiContext,
} from "./types/callapi-context";
import type {
	Body,
	GetCurrentRouteSchema,
	GetCurrentRouteSchemaKey,
	InferInitURL,
	ThrowOnErrorBoolean,
} from "./types/conditional-types";
import type {
	DefaultCallApiContext,
	DefaultMetaObject,
	DefaultPluginArray,
	DefaultThrowOnError,
} from "./types/default-types";
import type {
	BaseCallApiConfig,
	BaseCallApiExtraOptions,
	CallApiConfig,
	CallApiExtraOptions,
	CallApiParameters,
	CallApiRequestOptions,
	CallApiResult,
	GetBaseSchemaConfig,
	GetBaseSchemaRoutes,
} from "./types/options-types";
import type { AnyFunction } from "./types/type-helpers";
import { getFullAndNormalizedURL } from "./url";
import {
	createCombinedSignal,
	createTimeoutSignal,
	getBody,
	getFetchImpl,
	getHeaders,
	getMethod,
	getResolvedHeaders,
	splitConfig,
} from "./utils/common";
import { HTTPError } from "./utils/external/error";
import { isHTTPErrorInstance, isValidationErrorInstance } from "./utils/external/guards";
import { isFunction } from "./utils/guards";
import {
	getCurrentRouteSchemaKeyAndMainInitURL,
	handleConfigValidation,
	handleSchemaValidation,
	type BaseCallApiSchemaAndConfig,
	type BaseCallApiSchemaRoutes,
	type CallApiSchema,
	type CallApiSchemaConfig,
	type InferSchemaOutput,
} from "./validation";

const $GlobalRequestInfoCache: GlobalRequestInfoCache = new Map();

export const createFetchClientWithContext = <
	TOuterCallApiContext extends CallApiContext = DefaultCallApiContext,
>() => {
	const createFetchClient = <
		TBaseCallApiContext extends CallApiContext = TOuterCallApiContext,
		TBaseData = TBaseCallApiContext["Data"],
		TBaseErrorData = TBaseCallApiContext["ErrorData"],
		TBaseResultMode extends ResultModeType = TBaseCallApiContext["ResultMode"] extends ResultModeType ?
			TBaseCallApiContext["ResultMode"]
		:	ResultModeType,
		TBaseThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
		TBaseResponseType extends ResponseTypeType = ResponseTypeType,
		const TBaseSchemaAndConfig extends BaseCallApiSchemaAndConfig = BaseCallApiSchemaAndConfig,
		const TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
		TBaseMeta extends DefaultMetaObject = DefaultMetaObject,
		TComputedBaseSchemaConfig extends CallApiSchemaConfig = GetBaseSchemaConfig<TBaseSchemaAndConfig>,
		TComputedBaseSchemaRoutes extends BaseCallApiSchemaRoutes =
			GetBaseSchemaRoutes<TBaseSchemaAndConfig>,
		TComputedBaseCallApiContext extends DefaultCallApiContext = ResolveBaseCallApiContext<
			TBaseCallApiContext,
			TBaseData,
			TBaseErrorData,
			TBaseResultMode,
			TBaseMeta,
			TBasePluginArray
		>,
	>(
		initBaseConfig: BaseCallApiConfig<
			TComputedBaseCallApiContext,
			TBaseData,
			TBaseErrorData,
			TBaseResultMode,
			TBaseThrowOnError,
			TBaseResponseType,
			TBaseMeta,
			TBaseSchemaAndConfig,
			TBasePluginArray
		> = {} as never
	) => {
		const $LocalRequestInfoCache: RequestInfoCache = new Map();

		const callApi = async <
			TData = TBaseData,
			TErrorData = TBaseErrorData,
			TResultMode extends ResultModeType = TBaseResultMode,
			TCallApiContext extends CallApiContext = TComputedBaseCallApiContext,
			TThrowOnError extends ThrowOnErrorBoolean = TBaseThrowOnError,
			TResponseType extends ResponseTypeType = TBaseResponseType,
			const TSchemaConfig extends CallApiSchemaConfig = TComputedBaseSchemaConfig,
			TInitURL extends InferInitURL<TComputedBaseSchemaRoutes, TSchemaConfig> = InferInitURL<
				TComputedBaseSchemaRoutes,
				TSchemaConfig
			>,
			TCurrentRouteSchemaKey extends GetCurrentRouteSchemaKey<TSchemaConfig, TInitURL> =
				GetCurrentRouteSchemaKey<TSchemaConfig, TInitURL>,
			const TSchema extends CallApiSchema = GetCurrentRouteSchema<
				TComputedBaseSchemaRoutes,
				TCurrentRouteSchemaKey
			>,
			TBody extends InferSchemaOutput<TSchema["body"], Body> = InferSchemaOutput<TSchema["body"], Body>,
			const TPluginArray extends CallApiPlugin[] = TBasePluginArray,
			TComputedData = InferSchemaOutput<TSchema["data"], GetResponseType<TData, TResponseType>>,
			TComputedErrorData = InferSchemaOutput<
				TSchema["errorData"],
				GetResponseType<TErrorData, TResponseType>
			>,
			TComputedCallApiContext extends DefaultCallApiContext = ResolveCallApiContext<
				TCallApiContext,
				TComputedData,
				TComputedErrorData,
				TResultMode,
				TSchema,
				TPluginArray
			>,
			TComputedResult = CallApiResult<TComputedData, TComputedErrorData, TResultMode, TThrowOnError>,
		>(
			...[initURL, initConfig = {} as never]: CallApiParameters<
				TComputedData,
				TComputedErrorData,
				TResultMode,
				TComputedCallApiContext,
				TThrowOnError,
				TResponseType,
				TComputedBaseSchemaRoutes,
				TSchema,
				TComputedBaseSchemaConfig,
				TSchemaConfig,
				TInitURL,
				TCurrentRouteSchemaKey,
				TBody,
				TBasePluginArray,
				TPluginArray
			>
		): Promise<TComputedResult> => {
			const [fetchOptions, extraOptions] = splitConfig<CallApiExtraOptions>(initConfig);

			const initURLString = initURL.toString();

			const resolvedBaseConfig =
				isFunction(initBaseConfig) ?
					initBaseConfig({
						initURL: initURLString,
						options: extraOptions,
						request: fetchOptions,
					})
				:	initBaseConfig;

			const baseConfig = resolvedBaseConfig as Exclude<BaseCallApiConfig, AnyFunction>;
			const config = initConfig as CallApiConfig;

			const [baseFetchOptions, baseExtraOptions] = splitConfig<BaseCallApiExtraOptions>(baseConfig);

			const shouldSkipAutoMergeForOptions =
				baseExtraOptions.skipAutoMergeFor === "all" || baseExtraOptions.skipAutoMergeFor === "options";

			const shouldSkipAutoMergeForRequest =
				baseExtraOptions.skipAutoMergeFor === "all" || baseExtraOptions.skipAutoMergeFor === "request";

			// == Merged Extra Options
			const mergedExtraOptions = {
				...baseExtraOptions,
				...(!shouldSkipAutoMergeForOptions && extraOptions),
			};

			// == Merged Request Options
			const mergedRequestOptions = {
				...baseFetchOptions,
				...baseFetchOptions.extraFetchOptions,
				...(!shouldSkipAutoMergeForRequest && fetchOptions),
				...(!shouldSkipAutoMergeForRequest && fetchOptions.extraFetchOptions),
			} satisfies CallApiRequestOptions;

			const initURLResult = getCurrentRouteSchemaKeyAndMainInitURL({
				baseExtraOptions: baseConfig,
				extraOptions: config,
				initURL: initURLString,
			});

			const {
				resolvedCurrentRouteSchemaKey,
				resolvedHooks,
				resolvedInitURL,
				resolvedMiddlewares,
				resolvedOptions,
				resolvedRequest,
			} = await initializePluginsAndHooks({
				baseConfig,
				config,
				...initURLResult,
				options: mergedExtraOptions as CallApiExtraOptionsForHooks,
				request: {
					...mergedRequestOptions,
					headers: getResolvedHeaders({ baseHeaders: baseConfig.headers, headers: config.headers }),
					method: getMethod({ initURL: initURLResult.initURL, method: mergedRequestOptions.method }),
				},
			});

			const { fullURL, normalizedInitURL } = getFullAndNormalizedURL({
				baseURL: resolvedOptions.baseURL,
				debugMode: resolvedOptions.debugMode,
				initURL: resolvedInitURL,
				params: resolvedOptions.params,
				query: resolvedOptions.query,
			});

			const options = {
				...resolvedOptions,
				...resolvedHooks,
				...resolvedMiddlewares,
				fullURL,
				initURL: resolvedInitURL,
				initURLNormalized: normalizedInitURL,
			} satisfies CallApiExtraOptions;

			const dedupeStrategy = options.dedupeStrategy ?? extraOptionDefaults.dedupeStrategy;

			const resolvedDedupeStrategy =
				isFunction(dedupeStrategy) ?
					dedupeStrategy({ baseConfig, config, options, request: resolvedRequest })
				:	dedupeStrategy;

			const newFetchController = resolvedDedupeStrategy === "none" ? null : new AbortController();

			const timeoutSignal = createTimeoutSignal(options.timeout);

			const combinedSignal = createCombinedSignal(
				timeoutSignal,
				resolvedRequest.signal,
				newFetchController?.signal
			);

			const request = {
				...resolvedRequest,
				signal: combinedSignal,
			} satisfies CallApiRequestOptionsForHooks;

			const {
				getAbortErrorMessage,
				handleRequestCancelStrategy,
				handleRequestDeferStrategy,
				removeDedupeCacheEntry,
			} = await createDedupeManager({
				$GlobalRequestInfoCache,
				$LocalRequestInfoCache,
				baseConfig,
				config,
				newFetchController,
				options,
				request,
				resolvedDedupeStrategy,
			});

			const callApiLoose = callApi as unknown as CallApiLooseImpl;

			const { handleRefetch, refetch } = createRefetchManager({
				callApi: callApiLoose,
				callApiArgs: { config, initURL },
				options,
				removeDedupeCacheEntry,
			});

			options.refetch = refetch;

			try {
				handleRequestCancelStrategy();

				if (options.onRequest) {
					await executeHooks(options.onRequest({ baseConfig, config, options, request }));
				}

				const {
					extraOptionsValidationResult,
					requestOptionsValidationResult,
					resolvedSchema,
					resolvedSchemaConfig,
				} = await handleConfigValidation({
					baseExtraOptions,
					currentRouteSchemaKey: resolvedCurrentRouteSchemaKey,
					extraOptions,
					options,
					request,
				});

				// == Apply Schema Output for Extra Options
				Object.assign(options, extraOptionsValidationResult);

				const resolvedBody = getBody({
					body: requestOptionsValidationResult.body,
					bodySerializer: options.bodySerializer,
					bodyTransformer: options.bodyTransformer,
					resolvedHeaders: requestOptionsValidationResult.headers,
				});

				// == Apply Schema Output for Request Options
				Object.assign(request, {
					body: resolvedBody,
					headers: await getHeaders({
						auth: options.auth,
						body: resolvedBody,
						resolvedHeaders: requestOptionsValidationResult.headers,
					}),
					method: getMethod({
						initURL: resolvedInitURL,
						method: requestOptionsValidationResult.method,
					}),
				} satisfies CallApiRequestOptionsForHooks);

				const readyRequestContext = {
					baseConfig,
					config,
					options,
					request,
				} satisfies RequestContext;

				if (options.onRequestReady) {
					await executeHooks(options.onRequestReady(readyRequestContext));
				}

				const fetchApi = getFetchImpl({
					customFetchImpl: options.customFetchImpl,
					fetchMiddleware: options.fetchMiddleware,
					requestContext: readyRequestContext,
				});

				const response = await handleRequestDeferStrategy({ fetchApi, options, request });

				// == Also clone response when dedupeStrategy is set to "defer" to avoid error thrown from reading response.(whatever) more than once
				const shouldCloneResponse = Boolean(
					resolvedDedupeStrategy === "defer" || options.cloneResponse
				);

				const responseData = await resolveResponseData({
					response: shouldCloneResponse ? response.clone() : response,
					responseParser: options.responseParser,
					responseType: options.responseType,
					resultMode: options.resultMode,
				});

				if (!response.ok) {
					const validErrorData = await handleSchemaValidation(resolvedSchema, "errorData", {
						inputValue: responseData,
						response,
						resultMode: options.resultMode,
						schemaConfig: resolvedSchemaConfig,
					});

					// == Push all error handling responsibilities to the catch block if not retrying
					throw new HTTPError(
						{
							defaultHTTPErrorMessage: options.defaultHTTPErrorMessage,
							errorData: validErrorData,
							response,
						},
						{ cause: validErrorData }
					);
				}

				const validSuccessData = await handleSchemaValidation(resolvedSchema, "data", {
					inputValue: responseData,
					response,
					resultMode: options.resultMode,
					schemaConfig: resolvedSchemaConfig,
				});

				const successContext = {
					baseConfig,
					config,
					data: validSuccessData,
					options,
					request,
					response,
				} satisfies SuccessContext;

				if (options.onSuccess || options.onResponse) {
					await executeHooks(
						options.onSuccess?.(successContext),
						options.onResponse?.({ ...successContext, error: null })
					);
				}

				const successResult = resolveSuccessResult(successContext.data, {
					response: successContext.response,
					resultMode: options.resultMode,
				});

				return ((await handleRefetch()) ?? successResult) as never;

				// == Exhaustive Error handling
			} catch (error) {
				const { errorDetails, errorResult } = resolveErrorResult(error, options);

				const errorContext = {
					baseConfig,
					config,
					error: errorDetails.error as never,
					options,
					request,
					response: errorDetails.response as never,
				} satisfies ErrorContext;

				const shouldThrowOnError = Boolean(
					isFunction(options.throwOnError) ? options.throwOnError(errorContext) : options.throwOnError
				);

				const hookInfo = {
					errorInfoOptions: options,
					shouldThrowOnError,
				} satisfies ExecuteHookInfo;

				const { handleRetry } = createRetryManager({
					callApi: callApiLoose,
					callApiArgs: { config, initURL },
					error,
					errorContext,
					hookInfo,
					removeDedupeCacheEntry,
				});

				// eslint-disable-next-line unicorn/consistent-function-scoping -- Ignore
				const handleRefetchThenRetryOrGetResult = async () => {
					return (await handleRefetch()) ?? (await handleRetry()) ?? errorResult;
				};

				const responseContext: ResponseContext | null =
					(errorContext.response as Response | null) ? { ...errorContext, data: null } : null;

				if (isValidationErrorInstance(error)) {
					const hookError =
						(responseContext && options.onResponse) || options.onValidationError || options.onError ?
							await executeHooksInCatchBlock(
								[
									responseContext && options.onResponse?.(responseContext),
									options.onValidationError?.(errorContext),
									options.onError?.(errorContext),
								],
								hookInfo
							)
						:	null;

					return (hookError ?? (await handleRefetchThenRetryOrGetResult())) as never;
				}

				if (isHTTPErrorInstance<TErrorData>(error)) {
					const hookError =
						(responseContext && options.onResponse) || options.onResponseError || options.onError ?
							await executeHooksInCatchBlock(
								[
									responseContext && options.onResponse?.(responseContext),
									options.onResponseError?.(errorContext),
									options.onError?.(errorContext),
								],
								hookInfo
							)
						:	null;

					return (hookError ?? (await handleRefetchThenRetryOrGetResult())) as never;
				}

				if (error instanceof DOMException && error.name === "AbortError") {
					const message = getAbortErrorMessage();

					errorResult && (errorResult.error.message = message);

					!shouldThrowOnError && console.error(`${error.name}:`, message);
				}

				if (error instanceof DOMException && error.name === "TimeoutError") {
					const message = `Request timed out after ${options.timeout}ms`;

					errorResult && (errorResult.error.message = message);

					!shouldThrowOnError && console.error(`${error.name}:`, message);
				}

				const hookError =
					(responseContext && options.onResponse) || options.onRequestError || options.onError ?
						await executeHooksInCatchBlock(
							[
								responseContext && options.onResponse?.(responseContext),
								options.onRequestError?.(errorContext),
								options.onError?.(errorContext),
							],
							hookInfo
						)
					:	null;

				return (hookError ?? (await handleRefetchThenRetryOrGetResult())) as never;

				// == Removing the now unneeded AbortController from store
			} finally {
				removeDedupeCacheEntry();
			}
		};

		return callApi;
	};

	return createFetchClient;
};

export const createFetchClient = createFetchClientWithContext();

export const callApi = createFetchClient();
