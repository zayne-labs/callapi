import type { CallApiResultErrorVariant } from "@zayne-labs/callapi";
import { isHTTPErrorInstance } from "@zayne-labs/callapi/utils";
import { isObject } from "@zayne-labs/toolkit-type-helpers";
import type { AuthPluginOptions } from "./auth";
import { AuthFailureError } from "./error";

export type PossibleToken = string | null | undefined;

export type PossibleError = CallApiResultErrorVariant<unknown>["error"];

const isSessionRejected = (error: unknown) => {
	if (!isHTTPErrorInstance(error)) {
		return false;
	}

	const { status } = error.response;

	const isTemporaryFailure = status === 408 || status === 429 || status >= 500;

	return !isTemporaryFailure;
};

export type RefreshInfo = {
	refresh: NonNullable<AuthPluginOptions["refresh"]>;
	refreshToken: PossibleToken;
};

export const runRefresh = async (info: RefreshInfo) => {
	const { refresh, refreshToken } = info;

	try {
		const result = await refresh({ refreshToken });

		if (isObject(result) && result.error) {
			throw result.error.originalError;
		}

		return result !== false;
	} catch (error) {
		if (isSessionRejected(error)) {
			return false;
		}

		throw error;
	}
};

export const toFinalError = (error: Error): PossibleError | null => {
	if (error instanceof AuthFailureError && error.isSilent) {
		return null;
	}

	return {
		errorData: isHTTPErrorInstance(error) ? error.errorData : false,
		message: error.message,
		name: error.name,
		originalError: error,
	} as PossibleError;
};
