---
"@zayne-labs/callapi": major
---

CallApi v2: simpler middlewares, and requests can change what they inherit from the base config. See the [v2 post and upgrade guide](https://zayne-labs-callapi.vercel.app/blog/v2).

**Breaking changes**

- 💥 `fetchMiddleware` is now `middlewares`, an array of functions that call `next()`
- 🔀 An array of `middlewares` on a request replaces the base ones. Pass a function to keep them
- ↕️ Plugin middlewares run in the order the plugins are listed, instead of last to first
- 🔂 Listing the same middleware twice now runs it twice
- 🔥 Function base configs and `skipAutoMergeFor` are gone. Use a plugin's `setup` instead
- 🕳️ Responses without a body give `data: null` instead of a `SyntaxError`
- 🖼️ SVG and XHTML responses are read as text instead of a `Blob`
- 🧾 `toFormData` leaves out `undefined` instead of sending it as text
- 🌀 The default `dedupeKey` only looks at what's sent, so requests that differ only in options like `timeout` or `meta` count as duplicates
- 🏷️ The `Middlewares`, `FetchMiddlewareContext` and `InstanceContext` types are gone. Use `Middleware` and `MiddlewareContext`

**New**

- 🧩 `defineMiddleware` and `defineMiddlewareWithContext`, so a middleware can add its own typed options
- 📶 `speed` and `remainingTime` on stream events, reliable for downloads
- 🔁 `refetch()` returns `willRefetch`, `refetchCount` and `maxAttempts`
- 🪵 `debugMode` controls every log, and each one names the request

**Fixes**

- 📤 Different file uploads to the same URL no longer cancel each other
- ♾️ Recursive schemas no longer make every request fail
- 🛑 Aborted requests keep your own abort message
- 📱 Network errors are returned correctly in runtimes without `DOMException`
- 🧷 Passing `undefined` for `plugins` or `middlewares` keeps the base ones
