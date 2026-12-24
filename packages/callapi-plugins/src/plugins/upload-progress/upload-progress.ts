import type { FetchImpl, GetCallApiContext, RequestStreamContext } from "@zayne-labs/callapi";
import { definePluginWithContext } from "@zayne-labs/callapi/utils";

export type UploadProgressEvent = Pick<
	RequestStreamContext["event"],
	"progress" | "totalBytes" | "transferredBytes"
>;

export type UploadProgressPluginOptions = {
	/**
	 * Called as the request body is uploaded. Requests that set this are sent with `XMLHttpRequest`.
	 */
	onUploadProgress?: (event: UploadProgressEvent) => void;
};

const nullBodyStatuses = new Set([204, 205, 304]);

const parseResponseHeaders = (rawHeaders: string) => {
	const headers = new Headers();

	for (const line of rawHeaders.trim().split(/[\r\n]+/)) {
		const separatorIndex = line.indexOf(":");

		if (separatorIndex === -1) continue;

		headers.append(line.slice(0, separatorIndex).trim(), line.slice(separatorIndex + 1).trim());
	}

	return headers;
};

const canUseXHR = (init: RequestInit | undefined) => {
	if (typeof XMLHttpRequest === "undefined" || !init?.body) {
		return false;
	}

	// == XHR can't send a streamed body
	return !(init.body instanceof ReadableStream);
};

const createXHRFetch =
	(onUploadProgress: NonNullable<UploadProgressPluginOptions["onUploadProgress"]>): FetchImpl =>
	(input, init = {}) => {
		const { signal } = init;

		return new Promise<Response>((resolve, reject) => {
			if (signal?.aborted) {
				reject(signal.reason as Error);
				return;
			}

			const xhr = new XMLHttpRequest();

			xhr.open(init.method ?? "GET", input instanceof Request ? input.url : input.toString());
			xhr.responseType = "blob";
			xhr.withCredentials = init.credentials === "include";

			const headers = new Headers(init.headers);

			for (const [name, value] of headers) {
				xhr.setRequestHeader(name, value);
			}

			const abortXHR = () => xhr.abort();

			signal?.addEventListener("abort", abortXHR, { once: true });

			xhr.upload.addEventListener("progress", ({ lengthComputable, loaded, total }) => {
				const totalBytes = lengthComputable ? total : 0;

				onUploadProgress({
					progress: totalBytes === 0 ? 0 : (loaded / totalBytes) * 100,
					totalBytes,
					transferredBytes: loaded,
				});
			});

			xhr.addEventListener("load", () => {
				const body = nullBodyStatuses.has(xhr.status) ? null : (xhr.response as Blob);

				resolve(
					new Response(body, {
						headers: parseResponseHeaders(xhr.getAllResponseHeaders()),
						status: xhr.status,
						statusText: xhr.statusText,
					})
				);
			});

			xhr.addEventListener("error", () => reject(new TypeError("Network request failed")));

			xhr.addEventListener("abort", () => {
				reject(
					(signal?.reason as Error | undefined) ?? new DOMException("Request aborted", "AbortError")
				);
			});

			xhr.addEventListener("loadend", () => signal?.removeEventListener("abort", abortXHR));

			xhr.send(init.body as XMLHttpRequestBodyInit);
		});
	};

export const uploadProgressPlugin = () => {
	type UploadProgressContext = GetCallApiContext<{ InferredExtraOptions: UploadProgressPluginOptions }>;

	return definePluginWithContext<UploadProgressContext>()({
		/* eslint-disable perfectionist/sort-objects -- Keep plugin metadata first */
		id: "upload-progress",
		name: "Upload Progress",
		version: "1.0.0",

		middlewares: [
			/* eslint-enable perfectionist/sort-objects -- Keep plugin metadata first */
			({ init, next, options }) => {
				const { onRequestStream, onUploadProgress } = options;

				// == XHR can't send a streamed body
				if (!onUploadProgress || onRequestStream || !canUseXHR(init)) {
					return next();
				}

				const fetchImpl = createXHRFetch(onUploadProgress);

				return next({ fetch: fetchImpl });
			},
		],
	});
};
