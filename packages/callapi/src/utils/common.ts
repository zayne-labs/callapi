import { getAuthHeader, type ResolvedAuthOption } from "../auth";
import { fetchSpecificKeys } from "../constants/common";
import { extraOptionDefaults, requestOptionDefaults } from "../constants/defaults";
import type { RequestContext } from "../hooks";
import { composeMiddlewares, type Middleware } from "../middlewares";
import type { InferHeadersOption } from "../types/conditional-types";
import type {
	CallApiExtraOptions,
	CallApiRequestOptions,
	SharedExtraOptions,
} from "../types/options-types";
import type { DistributiveOmit } from "../types/type-helpers";
import { extractMethodFromURL } from "../url";
import type { CallApiSchema } from "../validation";
import { objectifyHeaders } from "./external";
import {
	isFunction,
	isPlainObject,
	isQueryString,
	isSerializableObject,
	isValidJsonString,
} from "./guards";

export const logInDebugMode = (context: {
	level: "error" | "warn";
	options: Pick<CallApiExtraOptions, "debugMode" | "fullURL">;
	reason: string;
	request: Pick<CallApiRequestOptions, "method">;
}) => {
	const { level, options, reason, request } = context;

	const { debugMode = extraOptionDefaults.debugMode, fullURL } = options;

	if (!debugMode) return;

	const log = level === "warn" ? console.warn : console.error;

	log(`[CallApi] ${reason}\n  [${request.method}] ${fullURL}`);
};

export const omitKeys = <
	TObject extends Record<string, unknown>,
	const TOmitArray extends Array<keyof TObject> | ReadonlyArray<keyof TObject>,
>(
	initialObject: TObject,
	keysToOmit: TOmitArray
) => {
	const updatedObject = {} as Record<string, unknown>;

	for (const [key, value] of Object.entries(initialObject)) {
		if (!keysToOmit.includes(key)) {
			updatedObject[key] = value;
		}
	}

	return updatedObject as DistributiveOmit<TObject, TOmitArray[number]>;
};

/**
 * @description Exported for tests
 * @internal
 */
export const pickKeys = <
	TObject extends Record<string, unknown>,
	const TPickArray extends Array<keyof TObject> | ReadonlyArray<keyof TObject>,
>(
	initialObject: TObject,
	keysToPick: TPickArray
) => {
	const updatedObject = {} as Record<string, unknown>;

	for (const [key, value] of Object.entries(initialObject)) {
		if (keysToPick.includes(key)) {
			updatedObject[key] = value;
		}
	}

	return updatedObject as Pick<TObject, TPickArray[number]>;
};

// eslint-disable-next-line ts-eslint/no-explicit-any -- Any is required here so that one can pass custom function type without type errors
export const splitConfig = <TExtraOptions extends SharedExtraOptions>(config: Record<string, any>) =>
	[
		pickKeys(config, fetchSpecificKeys) as CallApiRequestOptions,
		omitKeys(config, fetchSpecificKeys) as TExtraOptions,
	] as const;

export type GetResolvedHeadersOptions = {
	baseHeaders: CallApiRequestOptions["headers"];
	headers: InferHeadersOption<CallApiSchema>["headers"];
};

export const getResolvedHeaders = (options: GetResolvedHeadersOptions) => {
	const { baseHeaders, headers } = options;

	const resolvedHeaders =
		isFunction(headers) ?
			headers({ baseHeaders: objectifyHeaders(baseHeaders) })
		:	(headers ?? baseHeaders);

	return objectifyHeaders(resolvedHeaders);
};

const detectContentTypeHeader = (body: CallApiRequestOptions["body"]) => {
	if (isQueryString(body)) {
		return {
			"Content-Type": "application/x-www-form-urlencoded",
		};
	}

	if (isSerializableObject(body) || isValidJsonString(body)) {
		return {
			Accept: "application/json",
			"Content-Type": "application/json",
		};
	}

	return null;
};

export type GetHeadersOptions = {
	auth: ResolvedAuthOption;
	body: CallApiRequestOptions["body"];
	resolvedHeaders: CallApiRequestOptions["headers"];
};

export const getHeaders = (options: GetHeadersOptions) => {
	const { auth, body, resolvedHeaders } = options;

	const resolvedHeadersObject = objectifyHeaders(resolvedHeaders);

	const headersObject: Record<string, string> = {
		...getAuthHeader(auth),
		...resolvedHeadersObject,
	};

	const hasExistingContentType = new Headers(headersObject).has("Content-Type");

	if (!hasExistingContentType) {
		const contentTypeHeader = detectContentTypeHeader(body);
		contentTypeHeader && Object.assign(headersObject, contentTypeHeader);
	}

	return headersObject;
};

export type GetMethodContext = {
	/** The URL string that may contain method modifiers like "@get/" or "@post/" */
	initURL: string | undefined;
	/** Explicitly specified HTTP method */
	method: CallApiRequestOptions["method"];
};

export const getMethod = (ctx: GetMethodContext) => {
	const { initURL, method } = ctx;

	return (
		method?.toUpperCase() ?? extractMethodFromURL(initURL)?.toUpperCase() ?? requestOptionDefaults.method
	);
};

export type GetBodyOptions = Pick<GetHeadersOptions, "body" | "resolvedHeaders"> & {
	bodySerializer: CallApiExtraOptions["bodySerializer"];
	bodyTransformer: CallApiExtraOptions["bodyTransformer"];
};

const getMediaType = (contentType: string) => {
	return contentType.split(";", 1)[0]?.trim().toLowerCase();
};

export const getBody = (options: GetBodyOptions) => {
	const { body, bodySerializer, bodyTransformer, resolvedHeaders } = options;

	const headers = new Headers(resolvedHeaders as Record<string, string>);

	if (body !== undefined && bodyTransformer) {
		return bodyTransformer({ body, headers });
	}

	const contentTypeHeader = headers.get("content-type");
	const existingMediaType = contentTypeHeader ? getMediaType(contentTypeHeader) : null;

	if ((!existingMediaType || existingMediaType === "application/json") && isSerializableObject(body)) {
		const selectedBodySerializer = bodySerializer ?? extraOptionDefaults.bodySerializer;

		return selectedBodySerializer(body);
	}

	if (existingMediaType === "application/x-www-form-urlencoded" && isSerializableObject(body)) {
		return new URLSearchParams(body as Record<string, string>).toString();
	}

	return body;
};

/**
 * @description Exported for tests
 * @internal
 */
export const getInitFetchImpl = (customFetchImpl: CallApiExtraOptions["customFetchImpl"]) => {
	if (customFetchImpl) {
		return customFetchImpl;
	}

	if (typeof globalThis !== "undefined" && isFunction(globalThis.fetch)) {
		return globalThis.fetch;
	}

	throw new Error("No fetch implementation found");
};

export const getFetchImpl = (context: {
	customFetchImpl: CallApiExtraOptions["customFetchImpl"];
	middlewares: Middleware[] | undefined;
	requestContext: RequestContext;
}) => {
	const { customFetchImpl, middlewares = [], requestContext } = context;

	const initFetchImpl = getInitFetchImpl(customFetchImpl);

	const resolvedFetchImpl = composeMiddlewares({
		fetchImpl: initFetchImpl,
		middlewares,
		requestContext,
	});

	return resolvedFetchImpl;
};

export const waitFor = (ms: number) => {
	if (ms === 0) return;

	const promise = new Promise((resolve) => setTimeout(resolve, ms));

	return promise;
};

export const createCombinedSignal = (...signals: Array<AbortSignal | null | undefined>) => {
	const validSignals = signals.filter((signal) => signal != null);

	if (validSignals.length === 0) return;

	if (validSignals.length === 1) {
		return validSignals[0];
	}

	return AbortSignal.any(validSignals);
};

export const createTimeoutSignal = (ms: number | undefined) => {
	if (ms === undefined || ms === Infinity) return;

	return AbortSignal.timeout(ms);
};

export const deterministicHashFn = (value: unknown): string => {
	return JSON.stringify(value, (_, innerValue: unknown) => {
		if (!isPlainObject(innerValue)) {
			return innerValue;
		}

		const result: Record<string, unknown> = {};

		// eslint-disable-next-line unicorn/no-array-sort -- Not necessary here
		const sortedKeys = Object.keys(innerValue).sort();

		for (const key of sortedKeys) {
			result[key] = innerValue[key];
		}

		return result;
	});
};
