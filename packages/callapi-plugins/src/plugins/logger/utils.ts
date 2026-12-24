import type { CallApiConfig, ErrorContext } from "@zayne-labs/callapi";
import { getStatusTextMap } from "./constants";

const getStatusText = (status: number) => {
	const statusTextMap = getStatusTextMap();

	const statusText = statusTextMap.get(status) ?? "Unknown";

	return statusText;
};

export const formatMethod = (method: CallApiConfig["method"]) => {
	return `[${method?.toUpperCase()}]`;
};

export const formatURL = (url: string | undefined) => `'${url}'`;

export const formatRequest = (requestOptions: Pick<CallApiConfig, "fullURL" | "method">) => {
	const { fullURL, method } = requestOptions;

	return `${formatMethod(method)} ${formatURL(fullURL)}`;
};

export const formatDuration = (startTime: number | undefined) => {
	if (startTime === undefined) {
		return "";
	}

	const durationMs = Date.now() - startTime;

	return `(${durationMs}ms)`;
};

export const formatErrorReason = (error: Pick<ErrorContext["error"], "message" | "name">) => {
	return `${error.name}: ${error.message}`;
};

export const getStatusAndStatusText = (response: Response) => {
	const status = response.status;
	const statusText = response.statusText || getStatusText(status);

	return { status, statusText };
};
