# CallApi Plugins

<p align="center">
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi-plugins"><img src="https://img.shields.io/npm/v/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="npm version"></a>
   <a href="https://github.com/zayne-labs/callapi/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="license"></a>
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi-plugins"><img src="https://img.shields.io/npm/dm/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="downloads per month"></a>
</p>

Official plugins for [CallApi](https://github.com/zayne-labs/callapi): logging, auth with token refresh, toast notifications, caching and upload progress.

## Installation

```bash
npm install @zayne-labs/callapi-plugins @zayne-labs/callapi @zayne-labs/toolkit-type-helpers
```

Add `consola` too if you use the logger plugin.

## Usage

Each plugin has its own import path, so you only load the ones you use. Add them to a client with `plugins`:

```js
import { createFetchClient } from "@zayne-labs/callapi";
import { cachePlugin } from "@zayne-labs/callapi-plugins/cache";
import { loggerPlugin } from "@zayne-labs/callapi-plugins/logger";

const api = createFetchClient({
	baseURL: "https://api.example.com",
	plugins: [cachePlugin(), loggerPlugin({ enabled: process.env.NODE_ENV === "development" })],
});
```

Plugins passed to a single request replace the client's plugins. To keep them, pass a function:

```js
await api("/users", {
	plugins: ({ basePlugins }) => [...basePlugins, loggerPlugin({ mode: "verbose" })],
});
```

## Available Plugins

### Logger Plugin

Logs each request, response, error and retry to the console in color, using [consola](https://github.com/unjs/consola).

```js
import { createFetchClient } from "@zayne-labs/callapi";
import { loggerPlugin } from "@zayne-labs/callapi-plugins/logger";

const api = createFetchClient({
	baseURL: "https://api.example.com",
	plugins: [
		loggerPlugin({
			enabled: process.env.NODE_ENV === "development",
			mode: "verbose", // or "basic"
		}),
	],
});
```

**Configuration Options:**

- `enabled` - Toggle logging on/off (boolean or granular object)
- `mode` - "basic" or "verbose" logging
- `consoleObject` - Custom console implementation
- `redact` - Remove sensitive values from error data before it's logged in verbose mode

**Granular Control:**

```js
loggerPlugin({
	enabled: {
		onRequest: true,
		onSuccess: true,
		onError: true, // Fallback for all error types
		onValidationError: false, // Disable specific error types
	},
});
```

### Auth Plugin

Attaches the auth token to each request, refreshes the session when a request fails with `401`, and refetches it with the new token. When the session can't be recovered, it calls `onAuthFailure` (for example, to redirect to sign-in).

```js
import { callApi } from "@zayne-labs/callapi";
import { authPlugin } from "@zayne-labs/callapi-plugins/auth";

authPlugin({
	tokenStore: {
		getAccessToken: () => localStorage.getItem("accessToken"),
		getRefreshToken: () => localStorage.getItem("refreshToken"),
	},
	refresh: async ({ refreshToken }) => {
		const result = await callApi("https://api.example.com/token/refresh", {
			body: { refresh: refreshToken },
			method: "POST",
		});

		if (result.data) {
			localStorage.setItem("accessToken", result.data.access);
		}

		return result;
	},
	onAuthFailure: () => location.assign("/auth/signin"),
	routesToExemptFromAuthFailure: ["/auth/**"],
});
```

- `refresh()` returns the CallApi result, or `true` if it worked and `false` if the session is over.
- Requests that fail together share one `refresh()` call, and a batch of failures calls `onAuthFailure` once.
- On exempt pages, requests keep their original error. A dropped connection during `refresh()` never signs the user out.
- Other plugins can wait for `meta.auth.finalError` to see how it ended. The notify plugin already does. With `hooksExecutionMode: "sequential"`, register `authPlugin` before other plugins that define `onResponseError`.

### Notify Plugin

Shows error (and optionally success) messages through any toast library.

```js
import { notifyPlugin } from "@zayne-labs/callapi-plugins/notify";
import { toast } from "sonner";

notifyPlugin({
	notify: { error: toast.error, success: toast.success },
	errorsToSkip: ["AbortError"],
	endpointsToSkip: [{ endpoints: ["@get/auth/session"], on: "success" }],
});
```

- Errors are shown by default; enable successes with `success: true`.
- `errorMessage` / `successMessage` set what's shown, as text or a function (by default, `errorData.errors` for HTTP errors, otherwise the error message, and `data.message` for successes).
- With the auth plugin, a `401` that gets fixed is skipped, and an expired session is shown once.

### Cache Plugin

Caches successful text and JSON `GET` responses, with stale-while-revalidate and a pluggable store. It can also serve the last cached response when a request fails.

```js
import { cachePlugin, createLocalStorageCacheStore } from "@zayne-labs/callapi-plugins/cache";

cachePlugin({
	maxAge: 60_000,
	policy: "stale-while-revalidate", // "cache-first" | "no-cache" | "no-store"
	staleIfError: true, // off by default
	store: createLocalStorageCacheStore(), // in memory by default
});
```

### Upload Progress Plugin

Adds an `onUploadProgress` option that works in every browser, by sending those requests with `XMLHttpRequest`.

```js
import { uploadProgressPlugin } from "@zayne-labs/callapi-plugins/upload-progress";

const api = createFetchClient({ plugins: [uploadProgressPlugin()] });

await api("/upload", {
	method: "POST",
	body: file,
	onUploadProgress: ({ progress }) => console.log(`${progress.toFixed(1)}%`),
});
```

### Per-request options

The auth, notify and cache plugins read per-request overrides from their own `meta` namespace, merged over the options passed to the plugin:

```js
await api("/reports", {
	meta: {
		auth: { skip: true },
		cache: { policy: "no-cache" },
		notify: { error: false },
	},
});
```

## Plugin Development

A plugin can have `setup`, `hooks` and `middlewares`. This one logs how long each request takes:

```js
import { definePlugin } from "@zayne-labs/callapi/utils";

const timingPlugin = definePlugin({
	id: "timing",
	name: "Timing",

	middlewares: [
		async (ctx) => {
			const startTime = Date.now();
			const response = await ctx.next();

			console.info(`${ctx.input} took ${Date.now() - startTime}ms`);

			return response;
		},
	],
});
```

See the [plugin guide](https://callapi.zaynelabs.name.ng/docs/plugins) for everything a plugin can do.

## Documentation

For detailed documentation and examples, visit:

- [CallApi Documentation](https://callapi.zaynelabs.name.ng)
- [Plugin Guide](https://callapi.zaynelabs.name.ng/docs/plugins)
- [Logger Plugin Docs](https://callapi.zaynelabs.name.ng/docs/plugins/logger)
- [Auth Plugin Docs](https://callapi.zaynelabs.name.ng/docs/plugins/auth)
- [Notify Plugin Docs](https://callapi.zaynelabs.name.ng/docs/plugins/notify)
- [Cache Plugin Docs](https://callapi.zaynelabs.name.ng/docs/plugins/cache)
- [Upload Progress Plugin Docs](https://callapi.zaynelabs.name.ng/docs/plugins/upload-progress)

## Contributing

Contributions are welcome! Open an issue or pull request in the [main repository](https://github.com/zayne-labs/callapi).

## License

MIT © [Ryan Zayne](https://github.com/zayne-labs)
