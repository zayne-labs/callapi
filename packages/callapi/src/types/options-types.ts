import type { AuthOption } from "../auth";
import type { DedupeOptions } from "../dedupe";
import type { HookConfigOptions, HooksOrHooksArray } from "../hooks";
import type { FetchImpl, Middleware, MiddlewareOptions } from "../middlewares";
import type { CallApiPlugin } from "../plugins";
import type { RefetchOptions } from "../refetch";
import type { InferCallApiResult, ResponseParser, ResponseTypeType, ResultModeType } from "../result";
import type { RetryOptions } from "../retry";
import type { InitURLOrURLObject, URLOptions } from "../url";
import type { HTTPError } from "../utils/external/error";
import type {
	BaseCallApiSchemaAndConfig,
	BaseCallApiSchemaRoutes,
	CallApiSchema,
	CallApiSchemaConfig,
	InferSchemaOutput,
} from "../validation";
import type { CallApiContext } from "./callapi-context";
import type {
	Body,
	GetCurrentRouteSchema,
	HeadersOption,
	InferRequestOptions,
	InferRequiredExtraOptions,
	MethodUnion,
	RequiredResultExtraOptions,
	ResultModeForErrorData,
	SerializableObject,
	ThrowOnErrorBoolean,
	ThrowOnErrorForErrorData,
} from "./conditional-types";
import type {
	DefaultBaseMiddlewareArray,
	DefaultCallApiContext,
	DefaultDataType,
	DefaultMetaObject,
	DefaultMiddlewareArray,
	DefaultPluginArray,
	DefaultThrowOnError,
} from "./default-types";
import type { NoInferUnMasked, NonNullableUnknown, OmitStrict, Writeable } from "./type-helpers";

// eslint-disable-next-line ts-eslint/no-empty-object-type -- This needs to be empty to allow users to register their own meta
export interface Register {
	// == meta: MetaObject
}

export type GlobalMeta =
	Register extends { meta?: infer TMeta extends DefaultMetaObject } ? TMeta : DefaultMetaObject;

export type ModifiedRequestInit = RequestInit & {
	/**
	 * Required by `fetch` when `body` is a stream. `onRequestStream` sets it for you.
	 */
	duplex?: "half";

	/**
	 * Custom fetch options that are merged into the final request configuration.
	 *
	 * This property is intended for environment-specific extensions not included in the standard web `RequestInit` type, such as `dispatcher` for Undici/Node.js or the `next` object for Next.js extended fetch.
	 */
	extraFetchOptions?: RequestInit;
};

export type CallApiRequestOptions<TBody = Body> = {
	/**
	 * Body of the request, can be a object or any other supported body type.
	 */
	body?: TBody;
	/**
	 * Headers to be used in the request.
	 */
	headers?: HeadersOption;
	/**
	 * HTTP method for the request.
	 * @default "GET"
	 */
	method?: MethodUnion;
	// eslint-disable-next-line perfectionist/sort-intersection-types -- Allow
} & Partial<OmitStrict<ModifiedRequestInit, "body" | "headers" | "method">>;

type RequestOptionsWithoutSchemaKeys = Omit<
	CallApiRequestOptions,
	keyof InferRequestOptions<CallApiSchema, string>
>;

export type SharedExtraOptions<
	TCallApiContext extends CallApiContext = DefaultCallApiContext,
	TData = DefaultDataType,
	TErrorData = DefaultDataType,
	TResultMode extends ResultModeType = ResultModeType,
	TThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TResponseType extends ResponseTypeType = ResponseTypeType,
	TBody = Body,
> = DedupeOptions
	& HookConfigOptions
	& HooksOrHooksArray<NoInferUnMasked<TCallApiContext>>
	& RefetchOptions
	& RequiredResultExtraOptions<TErrorData>
	& RetryOptions<TErrorData>
	& Partial<TCallApiContext["InferredExtraOptions"]>
	& URLOptions & {
		/**
		 * Automatically add an Authorization header value.
		 *
		 * Supports multiple authentication patterns:
		 * - String: Direct authorization header value
		 * - Auth object: Structured authentication configuration
		 */
		auth?: AuthOption;

		/**
		 * Custom function to serialize request body objects into strings.
		 *
		 * Useful for custom string serialization formats or when the default JSON
		 * serialization doesn't meet your needs.
		 *
		 * @example
		 * ```ts
		 * // XML serialization
		 * bodySerializer: (body) => {
		 *   return `<request>${Object.entries(body)
		 *     .map(([key, value]) => `<${key}>${value}</${key}>`)
		 *     .join('')}</request>`;
		 * }
		 *
		 * // Custom JSON with specific formatting
		 * bodySerializer: (body) => JSON.stringify(body, null, 2)
		 * ```
		 */
		bodySerializer?: (body: TBody extends SerializableObject ? TBody : SerializableObject) => string;

		/**
		 * Custom function to transform the request body before it is passed to fetch.
		 *
		 * Useful for converting plain objects into formats like `FormData`,
		 * `URLSearchParams`, `Blob`, or other Fetch-compatible body values.
		 *
		 * Takes precedence over `bodySerializer`.
		 *
		 * @example
		 * ```ts
		 * bodyTransformer: ({ body }) => {
		 *   const formData = new FormData();
		 *
		 *   Object.entries(body).forEach(([key, value]) => {
		 *     formData.append(key, String(value));
		 *   });
		 *
		 *   return formData;
		 * }
		 * ```
		 */
		bodyTransformer?: (context: { body: TBody; headers: Headers }) => Body;

		/**
		 * Whether to clone the response so it can be read multiple times.
		 *
		 * By default, response streams can only be consumed once. Enable this when you need
		 * to read the response in multiple places (e.g., in hooks and main code).
		 *
		 * @see https://developer.mozilla.org/en-US/docs/Web/API/Response/clone
		 * @default false
		 */
		cloneResponse?: boolean;

		/**
		 * Custom fetch implementation to replace the default fetch function.
		 *
		 * Useful for testing, adding custom behavior, or using alternative HTTP clients
		 * that implement the fetch API interface.
		 *
		 * @example
		 * ```ts
		 * // Use node-fetch in Node.js environments
		 * import fetch from 'node-fetch';
		 *
		 * // Mock fetch for testing
		 * customFetchImpl: async (url, init) => {
		 *   return new Response(JSON.stringify({ mocked: true }), {
		 *     status: 200,
		 *     headers: { 'Content-Type': 'application/json' }
		 *   });
		 * }
		 *
		 * // Add custom logging to all requests
		 * customFetchImpl: async (url, init) => {
		 *   console.log(`Fetching: ${url}`);
		 *   const response = await fetch(url, init);
		 *   console.log(`Response: ${response.status}`);
		 *   return response;
		 * }
		 *
		 * // Use with custom HTTP client
		 * customFetchImpl: async (url, init) => {
		 *   // Convert to your preferred HTTP client format
		 *   return await customHttpClient.request({
		 *     url: url.toString(),
		 *     method: init?.method || 'GET',
		 *     headers: init?.headers,
		 *     body: init?.body
		 *   });
		 * }
		 * ```
		 */
		customFetchImpl?: FetchImpl;

		/**
		 * Log to the console when a request is canceled, times out, or uses a relative URL on the server.
		 *
		 * Canceled and timed out requests aren't logged when `throwOnError` is on, since the error is thrown.
		 *
		 * @default true
		 */
		debugMode?: boolean;

		/**
		 * Default HTTP error message when server doesn't provide one.
		 *
		 * Can be a static string or a function that receives error context
		 * to generate dynamic error messages based on the response.
		 *
		 * @default "Request failed unexpectedly"
		 *
		 * @example
		 * ```ts
		 * // Static error message
		 * defaultHTTPErrorMessage: "API request failed. Please try again."
		 *
		 * // Dynamic error message based on status code
		 * defaultHTTPErrorMessage: ({ response }) => {
		 *   switch (response.status) {
		 *     case 401: return "Authentication required. Please log in.";
		 *     case 403: return "Access denied. Insufficient permissions.";
		 *     case 404: return "Resource not found.";
		 *     case 429: return "Too many requests. Please wait and try again.";
		 *     case 500: return "Server error. Please contact support.";
		 *     default: return `Request failed with status ${response.status}`;
		 *   }
		 * }
		 *
		 * // Include error data in message
		 * defaultHTTPErrorMessage: ({ errorData, response }) => {
		 *   const userMessage = errorData?.message || "Unknown error occurred";
		 *   return `${userMessage} (Status: ${response.status})`;
		 * }
		 * ```
		 */
		defaultHTTPErrorMessage?:
			string | ((context: Pick<HTTPError<TErrorData>, "errorData" | "response">) => string);

		/**
		 * Custom function to parse response strings into actual value instead of the default response.json().
		 *
		 * Useful when you need custom parsing logic for specific response formats.
		 *
		 * @example
		 * ```ts
		 * responseParser: (text) => {
		 *   return JSON.parse(text);
		 * }
		 *
		 * // Parse XML responses
		 * responseParser: (text) => {
		 *   const parser = new DOMParser();
		 *   const doc = parser.parseFromString(text, "text/xml");
		 *   return xmlToObject(doc);
		 * }
		 *
		 * // Parse CSV responses
		 * responseParser: (text) => {
		 *   const lines = text.split('\n');
		 *   const headers = lines[0].split(',');
		 *   const data = lines.slice(1).map(line => {
		 *     const values = line.split(',');
		 *     return headers.reduce((obj, header, index) => {
		 *       obj[header] = values[index];
		 *       return obj;
		 *     }, {});
		 *   });
		 *   return data;
		 * }
		 *
		 * ```
		 */
		responseParser?: ResponseParser<TData>;

		/**
		 * Expected response type, determines how the response body is parsed.
		 *
		 * Different response types trigger different parsing methods:
		 * - **"json"**: Parses as JSON using response.json()
		 * - **"text"**: Returns as plain text using response.text()
		 * - **"blob"**: Returns as Blob using response.blob()
		 * - **"arrayBuffer"**: Returns as ArrayBuffer using response.arrayBuffer()
		 * - **"stream"**: Returns the response body stream directly
		 *
		 * @default Based on the response's `Content-Type` header, or `"json"` when it has none
		 *
		 * @example
		 * ```ts
		 * // JSON API responses
		 * responseType: "json"
		 *
		 * // Plain text responses
		 * responseType: "text"
		 * // Usage: const csvData = await callApi("/export.csv", { responseType: "text" });
		 *
		 * // File downloads
		 * responseType: "blob"
		 * // Usage: const file = await callApi("/download/file.pdf", { responseType: "blob" });
		 *
		 * // Binary data
		 * responseType: "arrayBuffer"
		 * // Usage: const buffer = await callApi("/binary-data", { responseType: "arrayBuffer" });
		 *
		 * // Streaming responses
		 * responseType: "stream"
		 * // Usage: const stream = await callApi("/large-dataset", { responseType: "stream" });
		 * ```
		 */
		responseType?: TResponseType;

		/**
		 * Dictates how CallApi processes and returns the final result
		 *
		- **"all"** (default): Returns `{ data, error, response }`. Standard lifecycle.
		- **"onlyData"**: Returns only the data from the response.
		- **"onlyResponse"**: Returns only the `Response` object.
		- **"fetchApi"**: Also returns only the `Response` object, but also skips parsing of the response body internally and data/errorData schema validation.
		- **"withoutResponse"**: Returns `{ data, error }`. Standard lifecycle, but omits the `response` property.
		 *
		 *
		 * **Note:**
		 * By default, simplified modes (`"onlyData"`, `"onlyResponse"`, `"fetchApi"`) do not throw errors.
		 *	Success/failure should be handled via hooks or by checking the return value (e.g., `if (data)` or `if (response?.ok)`).
		 * To force an exception instead, set `throwOnError: true`.
		 *
		 *
		 * @default "all"
		 *
		 */
		resultMode?: ResultModeForErrorData<TErrorData, TResultMode>;

		/**
		 * Controls whether errors are thrown as exceptions or returned in the result.
		 *
		 * Can be a boolean or a function that receives the error context and decides whether to throw.
		 * When true, errors are thrown as exceptions instead of being returned in the result object.
		 *
		 * @default false
		 *
		 * @example
		 * ```ts
		 * // Always throw errors
		 * throwOnError: true
		 * try {
		 *   const { data } = await callApi("/users");
		 *   console.log("Users:", data);
		 * } catch (error) {
		 *   console.error("Request failed:", error);
		 * }
		 *
		 * // Never throw errors (default)
		 * throwOnError: false
		 * const { data, error } = await callApi("/users");
		 * if (error) {
		 *   console.error("Request failed:", error);
		 * }
		 *
		 * // Throw on client errors (4xx) but not server errors (5xx)
		 * throwOnError: ({ response }) => {
		 *   return response !== null && response.status >= 400 && response.status < 500;
		 * }
		 *
		 * // Throw only on specific status codes
		 * throwOnError: ({ response }) => {
		 *   return response !== null && [401, 403, 404].includes(response.status);
		 * }
		 *
		 * // Throw on validation errors but not network errors
		 * throwOnError: ({ error }) => error.name === "ValidationError"
		 * ```
		 */
		throwOnError?: ThrowOnErrorForErrorData<TErrorData, TThrowOnError>;

		/**
		 * Request timeout in milliseconds. Request will be aborted if it takes longer.
		 *
		 * Useful for preventing requests from hanging indefinitely and providing
		 * better user experience with predictable response times.
		 *
		 * @example
		 * ```ts
		 * // 5 second timeout
		 * timeout: 5000
		 *
		 * // Different timeouts for different endpoints
		 * const quickApi = createFetchClient({ timeout: 3000 }); // 3s for fast endpoints
		 * const slowApi = createFetchClient({ timeout: 30000 }); // 30s for slow operations
		 *
		 * // Per-request timeout override
		 * await callApi("/quick-data", { timeout: 1000 });
		 * await callApi("/slow-report", { timeout: 60000 });
		 *
		 * // No timeout (use with caution)
		 * timeout: 0
		 * ```
		 */
		timeout?: number;
	};

export type BaseCallApiExtraOptions<
	TBaseCallApiContext extends CallApiContext = DefaultCallApiContext,
	TBaseData = DefaultDataType,
	TBaseErrorData = DefaultDataType,
	TBaseResultMode extends ResultModeType = ResultModeType,
	TBaseThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TBaseResponseType extends ResponseTypeType = ResponseTypeType,
	TBaseMeta extends DefaultMetaObject = DefaultMetaObject,
	TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TBaseMiddlewareArray extends unknown[] = DefaultBaseMiddlewareArray,
	TBaseSchemaAndConfig extends BaseCallApiSchemaAndConfig = BaseCallApiSchemaAndConfig,
> = MiddlewareOptions<NoInferUnMasked<TBaseCallApiContext>>
	& SharedExtraOptions<
		TBaseCallApiContext,
		TBaseData,
		TBaseErrorData,
		TBaseResultMode,
		TBaseThrowOnError,
		TBaseResponseType
	> & {
		/**
		 * Default metadata for every request, available in hooks, middlewares and plugins as `options.meta`.
		 *
		 * A request that sets its own `meta` replaces this one entirely.
		 */
		meta?: TBaseMeta;

		/**
		 * Base middlewares, applied to every request made with this client.
		 */
		middlewares?: TBaseMiddlewareArray;

		/**
		 * Array of base CallApi plugins to extend library functionality.
		 *
		 * Base plugins are applied to all instances created from this base configuration
		 * and provide foundational functionality like authentication, logging, or caching.
		 *
		 * @example
		 * ```ts
		 * // Add logging plugin
		 *
		 * // Create base client with common plugins
		 * const callApi = createFetchClient({
		 *   baseURL: "https://api.example.com",
		 *   plugins: [loggerPlugin({ enabled: true })]
		 * });
		 *
		 * // All requests inherit base plugins
		 * await callApi("/users");
		 * await callApi("/posts");
		 *
		 * ```
		 */
		plugins?: TBasePluginArray;

		/**
		 * Base validation schemas for the client configuration.
		 *
		 * Defines validation rules for requests and responses that apply to all
		 * instances created from this base configuration. Provides type safety
		 * and runtime validation for API interactions.
		 */
		schema?: TBaseSchemaAndConfig;
	};

export type GetBaseSchemaRoutes<TBaseSchemaAndConfig extends BaseCallApiSchemaAndConfig> = Writeable<
	TBaseSchemaAndConfig["routes"],
	"deep"
>;

export type GetBaseSchemaConfig<TBaseSchemaAndConfig extends BaseCallApiSchemaAndConfig> = Writeable<
	NonNullable<TBaseSchemaAndConfig["config"]>,
	"deep"
>;

export type InferExtendSchemaContext<
	TBaseSchemaRoutes extends BaseCallApiSchemaRoutes,
	TCurrentRouteSchemaKey extends string,
> = {
	baseSchemaRoutes: TBaseSchemaRoutes;
	currentRouteSchema: GetCurrentRouteSchema<TBaseSchemaRoutes, TCurrentRouteSchemaKey>;
	currentRouteSchemaKey: TCurrentRouteSchemaKey;
};

export type GetExtendSchemaConfigContext<TBaseSchemaConfig extends CallApiSchemaConfig> = {
	baseSchemaConfig: TBaseSchemaConfig;
};
export type InferExtendPluginContext<TBasePluginArray extends CallApiPlugin[]> = {
	basePlugins: TBasePluginArray;
};

export type InferExtendMiddlewareContext<TBaseMiddlewareArray extends unknown[]> = {
	baseMiddlewares: Middleware[] & TBaseMiddlewareArray;
};

export type CallApiExtraOptions<
	TCallApiContext extends CallApiContext = DefaultCallApiContext,
	TData = DefaultDataType,
	TErrorData = DefaultDataType,
	TResultMode extends ResultModeType = ResultModeType,
	TThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TResponseType extends ResponseTypeType = ResponseTypeType,
	TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TPluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TBaseMiddlewareArray extends unknown[] = DefaultBaseMiddlewareArray,
	TMiddlewareArray extends unknown[] = DefaultMiddlewareArray,
	TBaseSchemaRoutes extends BaseCallApiSchemaRoutes = BaseCallApiSchemaRoutes,
	TSchema extends CallApiSchema = CallApiSchema,
	TBaseSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TCurrentRouteSchemaKey extends string = string,
	TBody extends InferSchemaOutput<TSchema["body"], Body> = InferSchemaOutput<TSchema["body"], Body>,
> = InferRequiredExtraOptions<TSchema, TBaseSchemaRoutes, TCurrentRouteSchemaKey, TCallApiContext>
	& Omit<
		SharedExtraOptions<
			TCallApiContext,
			TData,
			TErrorData,
			TResultMode,
			TThrowOnError,
			TResponseType,
			TBody
		>,
		keyof InferRequiredExtraOptions<CallApiSchema, BaseCallApiSchemaRoutes, string, CallApiContext>
	> & {
		/**
		 * Middlewares for this request. The first item runs first, and plugin middlewares always run after these.
		 *
		 * An array replaces the base middlewares. To keep them, pass a function that receives the base
		 * middlewares and returns the full list.
		 *
		 * @example
		 * ```ts
		 * // Replace the base middlewares, or drop them all with an empty array
		 * await callApi("/users", { middlewares: [timingMiddleware] });
		 *
		 * // Add to the base middlewares
		 * await callApi("/users", {
		 *   middlewares: ({ baseMiddlewares }) => [timingMiddleware, ...baseMiddlewares],
		 * });
		 *
		 * // Drop one base middleware
		 * await callApi("/users", {
		 *   middlewares: ({ baseMiddlewares }) => baseMiddlewares.filter((item) => item !== offlineMiddleware),
		 * });
		 * ```
		 */
		middlewares?:
			| TMiddlewareArray
			| ((context: InferExtendMiddlewareContext<TBaseMiddlewareArray>) => TMiddlewareArray);

		/**
		 * Array of instance-specific CallApi plugins or a function to configure plugins.
		 *
		 * A static array replaces the base plugins for this request. To keep them, pass a function
		 * that receives the base plugins and returns the full list.
		 *
		 * @example
		 * ```ts
		 * plugins: ({ basePlugins }) => [...basePlugins, metricsPlugin]
		 * ```
		 */
		plugins?: TPluginArray | ((context: InferExtendPluginContext<TBasePluginArray>) => TPluginArray);

		/**
		 * For instance-specific validation schemas
		 *
		 * Defines validation rules specific to this API instance, extending or overriding the base schema.
		 *
		 * Can be a static schema object or a function that receives base schema context and returns instance schemas.
		 *
		 */
		schema?:
			| TSchema
			| ((context: InferExtendSchemaContext<TBaseSchemaRoutes, TCurrentRouteSchemaKey>) => TSchema);

		/**
		 * Instance-specific schema configuration or a function to configure schema behavior.
		 *
		 * Controls how validation schemas are applied and behave for this specific API instance.
		 * Can override base schema configuration or extend it with instance-specific validation rules.
		 *
		 */
		schemaConfig?:
			TSchemaConfig | ((context: GetExtendSchemaConfigContext<TBaseSchemaConfig>) => TSchemaConfig);
	};

export type BaseCallApiConfig<
	TBaseCallApiContext extends CallApiContext = DefaultCallApiContext,
	TBaseData = DefaultDataType,
	TBaseErrorData = DefaultDataType,
	TBaseResultMode extends ResultModeType = ResultModeType,
	TBaseThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TBaseResponseType extends ResponseTypeType = ResponseTypeType,
	TBaseMeta extends DefaultMetaObject = DefaultMetaObject,
	TBaseSchemaAndConfig extends BaseCallApiSchemaAndConfig = BaseCallApiSchemaAndConfig,
	TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TBaseMiddlewareArray extends unknown[] = DefaultBaseMiddlewareArray,
> = BaseCallApiExtraOptions<
	TBaseCallApiContext,
	TBaseData,
	TBaseErrorData,
	TBaseResultMode,
	TBaseThrowOnError,
	TBaseResponseType,
	TBaseMeta,
	TBasePluginArray,
	TBaseMiddlewareArray,
	TBaseSchemaAndConfig
>
	& CallApiRequestOptions;

export type CallApiConfig<
	TCallApiContext extends CallApiContext = DefaultCallApiContext,
	TData = DefaultDataType,
	TErrorData = DefaultDataType,
	TResultMode extends ResultModeType = ResultModeType,
	TThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TResponseType extends ResponseTypeType = ResponseTypeType,
	TBaseSchemaRoutes extends BaseCallApiSchemaRoutes = BaseCallApiSchemaRoutes,
	TSchema extends CallApiSchema = CallApiSchema,
	TBaseSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TInitURL extends InitURLOrURLObject = InitURLOrURLObject,
	TCurrentRouteSchemaKey extends string = string,
	TBody extends InferSchemaOutput<TSchema["body"], Body> = InferSchemaOutput<TSchema["body"], Body>,
	TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TPluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TBaseMiddlewareArray extends unknown[] = DefaultBaseMiddlewareArray,
	TMiddlewareArray extends unknown[] = DefaultMiddlewareArray,
> = CallApiExtraOptions<
	TCallApiContext,
	TData,
	TErrorData,
	TResultMode,
	TThrowOnError,
	TResponseType,
	TBasePluginArray,
	TPluginArray,
	TBaseMiddlewareArray,
	TMiddlewareArray,
	TBaseSchemaRoutes,
	TSchema,
	TBaseSchemaConfig,
	TSchemaConfig,
	TCurrentRouteSchemaKey,
	TBody
>
	& InferRequestOptions<TSchema, TInitURL, TBody>
	& RequestOptionsWithoutSchemaKeys;

export type CallApiParameters<
	TData = DefaultDataType,
	TErrorData = DefaultDataType,
	TResultMode extends ResultModeType = ResultModeType,
	TCallApiContext extends CallApiContext = DefaultCallApiContext,
	TThrowOnError extends ThrowOnErrorBoolean = DefaultThrowOnError,
	TResponseType extends ResponseTypeType = ResponseTypeType,
	TBaseSchemaRoutes extends BaseCallApiSchemaRoutes = BaseCallApiSchemaRoutes,
	TSchema extends CallApiSchema = CallApiSchema,
	TBaseSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TSchemaConfig extends CallApiSchemaConfig = CallApiSchemaConfig,
	TInitURL extends InitURLOrURLObject = InitURLOrURLObject,
	TCurrentRouteSchemaKey extends string = string,
	TBody extends InferSchemaOutput<TSchema["body"], Body> = InferSchemaOutput<TSchema["body"], Body>,
	TBasePluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TPluginArray extends CallApiPlugin[] = DefaultPluginArray,
	TBaseMiddlewareArray extends unknown[] = DefaultBaseMiddlewareArray,
	TMiddlewareArray extends unknown[] = DefaultMiddlewareArray,
	TComputedRequiredOptions = InferRequestOptions<TSchema, TInitURL, TBody>
		& InferRequiredExtraOptions<TSchema, TBaseSchemaRoutes, TCurrentRouteSchemaKey, TCallApiContext>,
	TComputedConfig = CallApiConfig<
		TCallApiContext,
		TData,
		TErrorData,
		TResultMode,
		TThrowOnError,
		TResponseType,
		TBaseSchemaRoutes,
		TSchema,
		TBaseSchemaConfig,
		TSchemaConfig,
		TInitURL,
		TCurrentRouteSchemaKey,
		TBody,
		TBasePluginArray,
		TPluginArray,
		TBaseMiddlewareArray,
		TMiddlewareArray
	>,
> =
	NonNullableUnknown extends TComputedRequiredOptions ? [initURL: TInitURL, config?: TComputedConfig]
	:	[initURL: TInitURL, config: TComputedConfig];

export type CallApiResult<
	TData,
	TErrorData,
	TResultMode extends ResultModeType,
	TThrowOnError extends ThrowOnErrorBoolean,
> = InferCallApiResult<TData, TErrorData, TResultMode, TThrowOnError>;

export type CallApiResultLoose<
	TData,
	TErrorData,
	TResultMode extends ResultModeType = ResultModeType,
	TThrowOnError extends ThrowOnErrorBoolean = ThrowOnErrorBoolean,
> = InferCallApiResult<TData, TErrorData, TResultMode, TThrowOnError>;
