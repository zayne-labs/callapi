import type { CallApiRequestOptions } from "../../types/options-types";
import { isPlainObject } from "../guards";

export const objectifyHeaders = (headers: CallApiRequestOptions["headers"]) => {
	if (!headers) {
		return {};
	}

	if (isPlainObject(headers)) {
		const definedHeaderEntries = Object.entries(headers).filter(([, value]) => value !== undefined);

		return Object.fromEntries(definedHeaderEntries) as Record<string, string>;
	}

	return Object.fromEntries(headers);
};
