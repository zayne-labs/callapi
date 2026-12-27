<h1 align="center">CallApi</h1>

<p align="center">
  <img src="https://raw.githubusercontent.com/zayne-labs/callapi/refs/heads/main/apps/docs/public/logo.png" alt="CallApi Logo" width="30%">
</p>

<p align="center">
   <!-- <a href="https://deno.bundlejs.com/badge?q=@zayne-labs/callapi,@zayne-labs/callapi&treeshake=%5B*%5D,%5B%7B+createFetchClient+%7D%5D&config=%7B%22compression%22:%7B%22type%22:%22brotli%22,%22quality%22:11%7D%7D"><img src="https://deno.bundlejs.com/badge?q=@zayne-labs/callapi,@zayne-labs/callapi&treeshake=%5B*%5D,%5B%7B+createFetchClient+%7D%5D&config=%7B%22compression%22:%7B%22type%22:%22brotli%22,%22quality%22:11%7D%7D" alt="bundle size"></a> -->
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi"><img src="https://img.shields.io/npm/v/@zayne-labs/callapi?style=flat&color=EFBA5F" alt="npm version"></a>
   <a href="https://github.com/zayne-labs/callapi/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@zayne-labs/callapi?style=flat&color=EFBA5F" alt="license"></a>
   <a href="https://www.npmjs.com/package/@zayne-labs/callapi"><img src="https://img.shields.io/npm/dm/@zayne-labs/callapi?style=flat&color=EFBA5F" alt="downloads per month"></a>
   <a href="https://github.com/zayne-labs/callapi/graphs/commit-activity"><img src="https://img.shields.io/github/commit-activity/m/zayne-labs/callapi?style=flat&color=EFBA5F" alt="commit activity"></a>
   <a href="https://deepwiki.com/zayne-labs/callapi"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>
 </p>

<p align="center">
  <b>A type-safe fetch wrapper. Describe your API once, and every call is typed, validated and returns its errors.</b>
</p>

<p align="center">
  <a href="https://callapi.zaynelabs.name.ng"><b>Documentation</b></a> ·
  <a href="https://callapi.zaynelabs.name.ng/docs/getting-started"><b>Getting Started</b></a> ·
  <a href="https://github.com/zayne-labs/callapi/tree/main/packages/callapi-plugins"><b>Plugins</b></a>
</p>

---

## Why CallApi?

With plain fetch, every app ends up writing the same code for errors, retries, duplicate requests and response parsing. CallApi does all of that, and still takes the same URL and options as fetch.

**About 7KB. Zero dependencies. Works in browsers, Node 18+, Deno, Bun and Cloudflare Workers.**

## Installation

```bash
npm install @zayne-labs/callapi
```

```js
import { callApi, createFetchClient } from "@zayne-labs/callapi";

// One-off request
const { data, error } = await callApi("https://api.example.com/users");

// A client with shared settings
const callMainApi = createFetchClient({
	baseURL: "https://api.example.com",
	retryAttempts: 2,
	timeout: 10_000,
});
```

Or from a CDN:

```html
<script type="module">
	import { callApi } from "https://esm.run/@zayne-labs/callapi@latest";
</script>
```

## Features

### Schema Validation

Describe each route once. Every call to it is typed, and its response is checked at runtime. Works with Zod, Valibot, ArkType and any other [Standard Schema](https://standardschema.dev) library.

```ts
import { createFetchClient } from "@zayne-labs/callapi";
import { defineSchema } from "@zayne-labs/callapi/utils";
import { z } from "zod";

const callMainApi = createFetchClient({
	schema: defineSchema({
		"/users/:id": {
			data: z.object({
				id: z.number(),
				name: z.string(),
			}),
		},
	}),
});

// Fully typed + validated
const { data: user, error } = await callMainApi("/users/:id", {
	params: { id: 123 },
});

if (!error) {
	user.name; // string
}
```

### Request Deduplication

A user clicks a button five times? Only one request is sent, so an older response can't overwrite a newer one.

```js
const req1 = callApi("/api/user");
const req2 = callApi("/api/user"); // Cancels req1 (can be configured to share its response instead)
```

### Smart Response Parsing

Reads the `Content-Type` header and parses the body to match.

```js
const { data } = await callApi("/api/data"); // JSON? Parsed.
```

### Error Handling

Errors are returned, not thrown, so you never need `try/catch` to find out what went wrong.

```js
import { isHTTPError, isValidationError } from "@zayne-labs/callapi/utils";

const { data, error } = await callApi("/api/users");

if (isHTTPError(error)) {
	console.log(error.errorData); // The API's error response body
}

if (isValidationError(error)) {
	console.log(error.errorData); // The schema validation issues
}
```

Prefer try/catch? Set `throwOnError: true`.

### Retries

Only `GET` requests and temporary errors, such as `429` or `503`, are retried by default.

```js
await callApi("/api/data", {
	retryAttempts: 3,
	retryStrategy: "exponential",
});
```

### URL Helpers

Fill in URL params, add a query string, or set the method in the URL.

```js
await callApi("/users/:id", { params: { id: 123 } });
await callApi("/search", { query: { q: "test" } });
await callApi("@delete/users/123");
```

### Hooks

Run code at each stage of a request.

```js
const api = createFetchClient({
	onRequest: ({ request }) => {
		request.headers.Authorization = `Bearer ${token}`;
	},
	onError: ({ error }) => {
		Sentry.captureException(error);
	},
	onResponseStream: ({ event }) => {
		console.log(`Downloaded ${event.progress}%`);
	},
});
```

### Plugins

Package setup, hooks and middlewares to reuse across clients. There are [official plugins](https://callapi.zaynelabs.name.ng/docs/plugins) for auth, caching, notifications, logging and upload progress, or you can write your own:

```ts
import { createFetchClient, type GetCallApiContext } from "@zayne-labs/callapi";
import { definePluginWithContext } from "@zayne-labs/callapi/utils";

// Types the metadata this plugin reads and writes
type MetricsContext = GetCallApiContext<{ Meta: { startTime?: number } }>;

const metricsPlugin = definePluginWithContext<MetricsContext>()({
	id: "metrics",
	name: "Metrics Plugin",

	setup: ({ options }) => ({
		options: {
			...options,
			meta: { ...options.meta, startTime: Date.now() },
		},
	}),

	hooks: {
		onSuccess: ({ options }) => {
			const duration = Date.now() - (options.meta?.startTime ?? Date.now());

			console.info(`Request took ${duration}ms`);
		},
	},

	middlewares: [
		async (ctx) => {
			console.info("→", ctx.input);

			const response = await ctx.next();

			console.info("←", response.status);
			return response;
		},
	],
});

const api = createFetchClient({
	plugins: [metricsPlugin],
});
```

See the [documentation](https://callapi.zaynelabs.name.ng/docs) for everything else, including middlewares, timeouts, streaming progress and result modes.

Coming from axios, ky or ofetch? See [how CallApi compares](https://callapi.zaynelabs.name.ng/docs/comparisons).

## License

MIT © [Ryan Zayne](https://github.com/ryan-zayne)
