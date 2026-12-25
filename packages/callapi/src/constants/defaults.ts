import type { RequestContext } from "../hooks";
import type { CallApiConfig, CallApiExtraOptions } from "../types/options-types";
import { deterministicHashFn } from "../utils/common";
import { isObject, isSerializableObject } from "../utils/guards";

const getDefaultDedupeKey = ({ options, request }: RequestContext) => {
	const body = request.body instanceof URLSearchParams ? request.body.toString() : request.body;

	// == Files and streams can't be compared, so these requests are never treated as duplicates
	if (isObject(body) && !isSerializableObject(body)) return;

	const requestDetails = { auth: options.auth, request: { ...request, body } };

	return `${options.fullURL}-${deterministicHashFn(requestDetails)}`;
};

export const extraOptionDefaults = {
	// Common defaults
	bodySerializer: JSON.stringify,
	debugMode: true,
	dedupeCacheScope: "local",

	// Dedupe defaults

	dedupeCacheScopeKey: "default",
	dedupeKey: getDefaultDedupeKey,
	dedupeStrategy: "cancel",
	defaultHTTPErrorMessage: "Request failed unexpectedly",

	// Hook defaults
	hooksExecutionMode: "parallel",

	// Refetch defaults
	refetchAttempts: 1,

	// Response defaults
	responseParser: JSON.parse,
	responseType: "json",

	resultMode: "all",
	// Retry Defaults
	retryAttempts: 0,
	retryCondition: () => true,
	retryDelay: 1000,
	retryMaxDelay: 10000,
	retryMethods: ["GET"],
	retryStatusCodes: [408, 409, 425, 429, 500, 502, 503, 504],
	retryStrategy: "linear",
} as const satisfies CallApiExtraOptions;

export const requestOptionDefaults = {
	method: "GET",
} as const satisfies CallApiConfig;
