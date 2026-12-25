# CallApi Plugins

<p align="center">
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi-plugins"><img src="https://img.shields.io/npm/v/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="npm version"></a>
   <a href="https://github.com/zayne-labs/callapi/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="license"></a>
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi-plugins"><img src="https://img.shields.io/npm/dm/@zayne-labs/callapi-plugins?style=flat&color=EFBA5F" alt="downloads per month"></a>
</p>

A collection of official plugins for [CallApi](https://github.com/zayne-labs/callapi) that extend its functionality with common patterns and utilities.

## Installation

```bash
# npm
npm install @zayne-labs/callapi-plugins

# pnpm
pnpm add @zayne-labs/callapi-plugins
```

**Note:** This package requires `@zayne-labs/callapi` and `@zayne-labs/toolkit-type-helpers` as peer dependencies. `consola` is only needed if you use the logger plugin.

Each plugin has its own entry point, so importing one never loads another plugin's code or dependencies:

```js
import { callApi } from "@zayne-labs/callapi";
import { authPlugin } from "@zayne-labs/callapi-plugins/auth";
import { loggerPlugin } from "@zayne-labs/callapi-plugins/logger";
```

## Available Plugins

### Logger Plugin

Comprehensive HTTP request/response logging with beautiful console output, built on top of [consola](https://github.com/unjs/consola).

**Features:**

- Logs all HTTP requests and responses
- Tracks errors and retries
- Color-coded console output
- Customizable logging options
- Granular control over what gets logged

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

Attaches the auth token to each request, refreshes the session when a request fails with `401`, and refetches it with the new token. When the session can't be recovered, it calls `onAuthFailure` (e.g. to redirect to sign-in).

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

## Usage

Import and use plugins with your CallApi instance:

```js
import { createFetchClient } from "@zayne-labs/callapi";
import { loggerPlugin } from "@zayne-labs/callapi-plugins/logger";

// Base configuration
const api = createFetchClient({
	baseURL: "https://api.example.com",
	plugins: [
		loggerPlugin({
			enabled: process.env.NODE_ENV === "development",
		}),
	],
});

// Per-request plugins replace the base plugins for that call
const { data } = await api("/users", {
	plugins: [loggerPlugin({ mode: "verbose" })],
});

// To keep the base plugins, pass a function instead
await api("/users", {
	plugins: ({ basePlugins }) => [...basePlugins, myPlugin], // myPlugin: see Plugin Development below
});
```

## Plugin Development

Want to create your own plugin? Check out the [plugin development guide](https://zayne-labs-callapi.vercel.app/docs/plugins) in the main CallApi documentation.

Basic plugin structure:

```js
import { definePlugin } from "@zayne-labs/callapi/utils";

const myPlugin = definePlugin({
	id: "my-plugin",
	name: "My Plugin",
	version: "1.0.0",

	setup: ({ request, options }) => {
		// Modify request/options before sending
		return { request, options };
	},

	hooks: {
		onRequest: (ctx) => {
			// Handle request lifecycle events
		},
		onSuccess: (ctx) => {
			// Handle successful responses
		},
	},
});
```

## Documentation

For detailed documentation and examples, visit:

- [CallApi Documentation](https://zayne-labs-callapi.vercel.app)
- [Plugin Guide](https://zayne-labs-callapi.vercel.app/docs/plugins)
- [Logger Plugin Docs](https://zayne-labs-callapi.vercel.app/docs/plugins/logger)
- [Auth Plugin Docs](https://zayne-labs-callapi.vercel.app/docs/plugins/auth)
- [Notify Plugin Docs](https://zayne-labs-callapi.vercel.app/docs/plugins/notify)
- [Cache Plugin Docs](https://zayne-labs-callapi.vercel.app/docs/plugins/cache)
- [Upload Progress Plugin Docs](https://zayne-labs-callapi.vercel.app/docs/plugins/upload-progress)

## Contributing

Contributions are welcome! Open an issue or pull request in the [main repository](https://github.com/zayne-labs/callapi).

## License

MIT © [Ryan Zayne](https://github.com/zayne-labs)
