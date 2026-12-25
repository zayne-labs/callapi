import { definePlugin } from "@zayne-labs/callapi/utils";
import { isObject, type AnyFunction } from "@zayne-labs/toolkit-type-helpers";
import { createConsola } from "consola";
import {
	formatDuration,
	formatErrorReason,
	formatMethod,
	formatRequest,
	formatURL,
	getStatusAndStatusText,
} from "./utils";

export type ConsoleLikeObject = {
	error?: AnyFunction<void>;
	fail?: AnyFunction<void>;
	log: AnyFunction<void>;
	success?: AnyFunction<void>;
	warn?: AnyFunction<void>;
};

const consola = createConsola({
	formatOptions: {
		colors: true,
		columns: 80,
		compact: 10,
		date: false,
		fancy: true,
	},
});

export type LoggerOptions = {
	/**
	 * Custom console object
	 */
	consoleObject?: ConsoleLikeObject;
	/**
	 * Turn logging on or off, for everything or per event.
	 *
	 * A specific event wins over a general one, so `{ onError: true, onValidationError: false }` logs every error
	 * except validation errors.
	 * @default true
	 */
	enabled?:
		| boolean
		| {
				onError?: boolean;
				onRequest?: boolean;
				onRequestError?: boolean;
				onResponse?: boolean;
				onResponseError?: boolean;
				onRetry?: boolean;
				onSuccess?: boolean;
				onValidationError?: boolean;
		  };
	/**
	 * Enable or disable verbose mode
	 */
	mode?: "basic" | "verbose";
	/**
	 * Redact sensitive values before verbose error data is logged
	 */
	redact?: (value: unknown) => unknown;
};

/* eslint-disable ts-eslint/no-unsafe-argument -- Ignore for now */
export const defaultConsoleObject: ConsoleLikeObject = {
	error: (...args) => consola.error("", ...args),
	fail: (...args) => consola.fail("", ...args),
	log: (...args) => consola.info("", ...args),
	success: (...args) => consola.success("", ...args),
	warn: (...args) => consola.warn("", ...args),
};
/* eslint-enable ts-eslint/no-unsafe-argument -- Ignore for now */

export const loggerPlugin = (options: LoggerOptions = {}) => {
	type LogEvent = keyof Exclude<LoggerOptions["enabled"], boolean | undefined>;

	const {
		consoleObject = defaultConsoleObject,
		enabled = true,
		mode = "basic",
		redact = (value: unknown) => value,
	} = options;

	const startTimes = new WeakMap<object, number>();

	const isVerboseMode = mode === "verbose";

	const lineBreak = "\n";

	const successLog = consoleObject.success ?? consoleObject.log;

	const errorLog = consoleObject.error ?? consoleObject.fail ?? consoleObject.log;

	const getLogSetting = (event: LogEvent) => (isObject(enabled) ? enabled[event] : enabled);

	return definePlugin({
		/* eslint-disable perfectionist/sort-objects -- Ignore for now */
		id: "logger",
		name: "Logger",
		version: "1.1.0",

		hooks: {
			/* eslint-enable perfectionist/sort-objects -- Ignore */
			onRequest: (ctx) => {
				startTimes.set(ctx.request, Date.now());

				if (!getLogSetting("onRequest")) return;

				consoleObject.log(formatRequest({ fullURL: ctx.options.fullURL, method: ctx.request.method }));
			},

			onRequestError: (ctx) => {
				const isEnabled = getLogSetting("onRequestError") ?? getLogSetting("onError");

				if (!isEnabled) return;

				const message = [
					`${formatMethod(ctx.request.method)} Request failed ${formatURL(ctx.options.fullURL)}`,
					`Reason: ${formatErrorReason(ctx.error)}`,
				].join(lineBreak);

				errorLog(message);
			},

			onResponseError: (ctx) => {
				const isEnabled =
					getLogSetting("onResponseError") ?? getLogSetting("onResponse") ?? getLogSetting("onError");

				if (!isEnabled) return;

				const duration = formatDuration(startTimes.get(ctx.request));

				const { status, statusText } = getStatusAndStatusText(ctx.response);

				const message = [
					`${formatMethod(ctx.request.method)} ${status} (${statusText}) ${formatURL(ctx.options.fullURL)} ${duration}`,
					`Reason: ${formatErrorReason(ctx.error)}`,
				].join(lineBreak);

				if (isVerboseMode) {
					const verboseMessage = [message, "ErrorData: "].join(lineBreak);

					errorLog(verboseMessage, redact(ctx.error.errorData));
					return;
				}

				errorLog(message);
			},

			onRetry: (ctx) => {
				if (!getLogSetting("onRetry")) return;

				const log = consoleObject.warn ?? consoleObject.log;

				log(
					`${formatMethod(ctx.request.method)} Retry attempt #${ctx.retryAttemptCount} ${formatURL(ctx.options.fullURL)}`
				);
			},

			onSuccess: (ctx) => {
				const isEnabled = getLogSetting("onSuccess") ?? getLogSetting("onResponse");

				if (!isEnabled) return;

				const { status, statusText } = getStatusAndStatusText(ctx.response);

				const duration = formatDuration(startTimes.get(ctx.request));

				successLog(
					`${formatMethod(ctx.request.method)} ${status} (${statusText}) ${formatURL(ctx.options.fullURL)} ${duration}`
				);
			},

			onValidationError: (ctx) => {
				const isEnabled = getLogSetting("onValidationError") ?? getLogSetting("onError");

				if (!isEnabled) return;

				const message = [
					`${formatMethod(ctx.request.method)} Validation failed (${ctx.error.issueCause.toUpperCase()}) ${formatURL(ctx.options.fullURL)}`,
					`Reason: ${formatErrorReason({ message: ctx.error.message, name: ctx.error.name })}`,
				].join(lineBreak);

				if (isVerboseMode) {
					const verboseMessage = [message, "Issues: "].join(lineBreak);

					errorLog(verboseMessage, redact(ctx.error.errorData));
					return;
				}

				errorLog(message);
			},
		},
	});
};
