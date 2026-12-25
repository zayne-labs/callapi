import { expect } from "vitest";
import type { CallApiRequestOptionsForHooks } from "../../src";
import { mockFetch } from "./setup";

const getStatusText = (status: number): string => {
	const statusTexts: Record<number, string> = {
		200: "OK",
		201: "Created",
		204: "No Content",
		400: "Bad Request",
		401: "Unauthorized",
		403: "Forbidden",
		404: "Not Found",
		422: "Unprocessable Entity",
		500: "Internal Server Error",
		502: "Bad Gateway",
		503: "Service Unavailable",
	};

	return statusTexts[status] ?? "Unknown";
};

type MockResponseOptions = {
	headers?: Record<string, string>;
	status?: number;
};

export const createMockResponse = (data: unknown, options: MockResponseOptions = {}): Response => {
	const { headers = {}, status = 200 } = options;

	return Response.json(data, {
		headers: {
			"Content-Type": "application/json",
			...headers,
		},
		status,
		statusText: getStatusText(status),
	});
};

export const createMockErrorResponse = (
	errorData: unknown,
	options: MockResponseOptions = {}
): Response => {
	return createMockResponse(errorData, { status: 400, ...options });
};

export const mockFetchSuccess = (data: unknown, options: MockResponseOptions = {}) => {
	const response = createMockResponse(data, options);
	mockFetch.mockResolvedValueOnce(response);
	return response;
};

export const mockFetchError = (errorData: unknown, options: MockResponseOptions = {}) => {
	const response = createMockErrorResponse(errorData, options);
	mockFetch.mockResolvedValueOnce(response);
	return response;
};

export const mockFetchSequence = (
	responses: Array<{
		data?: unknown;
		error?: Error;
		headers?: Record<string, string>;
		status?: number;
	}>
) => {
	for (const response of responses) {
		const { data, error, headers, status } = response;

		if (error) {
			mockFetch.mockRejectedValueOnce(error);
		} else {
			mockFetch.mockResolvedValueOnce(createMockResponse(data, { headers, status }));
		}
	}
};

export const getFetchCallCount = () => {
	return mockFetch.mock.calls.length;
};

export const resetFetchMock = () => {
	mockFetch.mockReset();
};

export const createFetchMock = () => {
	globalThis.fetch = mockFetch;

	return Object.assign(mockFetch, {
		[Symbol.dispose]: () => {
			resetFetchMock();
		},
	});
};

export const expectFetchCallCount = (count: number) => {
	expect(mockFetch).toHaveBeenCalledTimes(count);
};

export const getHeadersFromCall = (fetch: typeof mockFetch, callIndex = 0) => {
	const request = fetch.mock.calls[callIndex]?.[1] as CallApiRequestOptionsForHooks;
	return request.headers;
};
