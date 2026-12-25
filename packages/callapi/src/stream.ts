import {
	executeHooks,
	type RequestContext,
	type RequestStreamContext,
	type ResponseStreamContext,
} from "./hooks";
import type { Awaitable, DistributivePick } from "./types/type-helpers";
import { isString } from "./utils/guards";

export type StreamProgressEvent = {
	/**
	 * Current chunk of data being streamed.
	 *
	 * Will be `null` on the final completion tick (when progress reaches 100%).
	 */
	chunk: Uint8Array | null;
	/**
	 * Progress in percentage
	 */
	progress: number;
	/**
	 * Estimated time remaining in milliseconds.
	 *
	 * `undefined` when it can't be estimated yet, or when the total size is unknown (no `content-length`). `0` on the final completion tick.
	 */
	remainingTime: number | undefined;
	/**
	 * Transfer speed in bytes per second, averaged over the most recent chunks
	 */
	speed: number;
	/**
	 * Total size of data in bytes
	 */
	totalBytes: number;
	/**
	 * Amount of data transferred so far
	 */
	transferredBytes: number;
};

type CreateProgressEventOptions = Omit<StreamProgressEvent, "chunk" | "progress">
	& (
		| {
				chunk: null;
				isDone: true;
		  }
		| {
				chunk: Uint8Array;
				isDone?: false;
		  }
	);

const createProgressEvent = (options: CreateProgressEventOptions): StreamProgressEvent => {
	const { chunk, isDone, remainingTime, speed, totalBytes, transferredBytes } = options;

	let percentage = totalBytes === 0 ? 0 : transferredBytes / totalBytes;

	// == Avoid reporting 100% progress before the stream is actually finished (in case totalBytes is inaccurate)
	if (percentage >= 1) {
		// == Epsilon is used here to get as close as possible to 100% without reaching it.
		// == If we were to hardcode 0.99 here, the percentage could potentially go backwards.
		percentage = 1 - Number.EPSILON;
	}

	const progress = (isDone ? 1 : percentage) * 100;

	return {
		chunk,
		progress,
		remainingTime,
		speed,
		totalBytes,
		transferredBytes,
	};
};

const speedSampleSize = 10;

const createSpeedTracker = () => {
	const samples: Array<{ bytes: number; time: number }> = [];

	const speedTracker = (transferredBytes: number) => {
		const currentSample = { bytes: transferredBytes, time: performance.now() };

		samples.push(currentSample);

		if (samples.length > speedSampleSize) {
			samples.shift();
		}

		const oldestSample = samples[0] as (typeof samples)[number];

		const elapsedSeconds = (currentSample.time - oldestSample.time) / 1000;

		if (elapsedSeconds <= 0) {
			return 0;
		}

		const bytesSinceOldestSample = currentSample.bytes - oldestSample.bytes;

		return bytesSinceOldestSample / elapsedSeconds;
	};

	return speedTracker;
};

const estimateRemainingTime = (options: {
	hasKnownTotal: boolean;
	speed: number;
	totalBytes: number;
	transferredBytes: number;
}) => {
	const { hasKnownTotal, speed, totalBytes, transferredBytes } = options;

	const remainingBytes = totalBytes - transferredBytes;

	if (!hasKnownTotal || speed <= 0 || remainingBytes <= 0) return;

	return (remainingBytes / speed) * 1000;
};

const estimateBodySize = (body: RequestContext["request"]["body"]): number => {
	if (!body || body instanceof ReadableStream) {
		return 0;
	}

	const textEncoder = new TextEncoder();

	if (body instanceof FormData) {
		let size = 0;

		for (const [key, value] of body) {
			size += 40; // Size in bytes of a typical form boundary (e.g., '------WebKitFormBoundaryaxpyiPgbbPti10Rw'), used to help estimate upload size
			size += textEncoder.encode(`Content-Disposition: form-data; name="${key}"`).byteLength;
			size += isString(value) ? textEncoder.encode(value).byteLength : value.size;
		}

		return size;
	}

	if (body instanceof Blob) {
		return body.size;
	}

	if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
		return body.byteLength;
	}

	if (isString(body) || body instanceof URLSearchParams) {
		return textEncoder.encode(String(body)).byteLength;
	}

	return 0;
};

const createTrackedStream = (streamOptions: {
	initialTotalBytes: number;
	onStream: (event: StreamProgressEvent) => Awaitable<void>;
	streamBody: ReadableStream<Uint8Array<ArrayBuffer>>;
}) => {
	const { initialTotalBytes, onStream, streamBody } = streamOptions;

	const hasKnownTotal = initialTotalBytes > 0;
	const trackSpeed = createSpeedTracker();

	let totalBytes = initialTotalBytes;
	let transferredBytes = 0;
	let speed = 0;

	const reportProgress = async (
		progressOptions: DistributivePick<CreateProgressEventOptions, "chunk" | "isDone">
	) => {
		const { chunk, isDone } = progressOptions;

		if (isDone) {
			await onStream(
				createProgressEvent({
					chunk: null,
					isDone: true,
					remainingTime: 0,
					speed,
					totalBytes,
					transferredBytes,
				})
			);
			return;
		}

		transferredBytes += chunk.byteLength;
		totalBytes = Math.max(totalBytes, transferredBytes);
		speed = trackSpeed(transferredBytes);

		const remainingTime = estimateRemainingTime({ hasKnownTotal, speed, totalBytes, transferredBytes });

		await onStream(
			createProgressEvent({
				chunk,
				remainingTime,
				speed,
				totalBytes,
				transferredBytes,
			})
		);
	};

	return streamBody.pipeThrough(
		new TransformStream({
			flush: async () => {
				await reportProgress({ chunk: null, isDone: true });
			},
			start: async () => {
				await reportProgress({ chunk: new Uint8Array() });
			},
			transform: async (chunk, controller) => {
				controller.enqueue(chunk);
				await reportProgress({ chunk });
			},
		})
	);
};

type ToStreamableRequestContext = RequestContext & {
	init: RequestInit | undefined;
};

export const toStreamableRequest = (context: ToStreamableRequestContext): RequestInit | undefined => {
	const { baseConfig, config, init, options, request } = context;

	if (!options.onRequestStream || !init?.body) {
		return init;
	}

	const requestInstance = new Request(
		options.fullURL as NonNullable<typeof options.fullURL>,
		{ ...init, duplex: "half" } as RequestInit
	);

	const contentLength = requestInstance.headers.get("content-length");

	const initialTotalBytes =
		contentLength ? Math.max(0, Number(contentLength) || 0) : estimateBodySize(init.body);

	const streamBody = requestInstance.body;

	if (!streamBody) {
		return init;
	}

	const requestStreamContext = {
		baseConfig,
		config,
		options,
		request,
		requestInstance,
	} satisfies Omit<RequestStreamContext, "event">;

	const trackedStream = createTrackedStream({
		initialTotalBytes,
		onStream: async (event) => {
			await executeHooks(options.onRequestStream?.({ ...requestStreamContext, event }));
		},
		streamBody,
	});

	return {
		...init,
		body: trackedStream,
		duplex: "half",
		// == These include the `Content-Type` boundary generated for FormData bodies
		headers: requestInstance.headers,
	} as RequestInit;
};

type StreamableResponseContext = RequestContext & {
	response: Response;
};

export const toStreamableResponse = (context: StreamableResponseContext): Response => {
	const { baseConfig, config, options, request, response } = context;

	if (!options.onResponseStream || !response.body || response.status === 204) {
		return response;
	}

	const initialTotalBytes = Math.max(0, Number(response.headers.get("content-length")) || 0);

	const streamBody = response.body;

	const responseStreamContext = {
		baseConfig,
		config,
		options,
		request,
		response,
	} satisfies Omit<ResponseStreamContext, "event">;

	const stream = createTrackedStream({
		initialTotalBytes,
		onStream: async (event) => {
			await executeHooks(options.onResponseStream?.({ ...responseStreamContext, event }));
		},
		streamBody,
	});

	return new Response(stream, response);
};
