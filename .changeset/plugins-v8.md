---
"@zayne-labs/callapi-plugins": major
---

Four new plugins, and support for CallApi v2. See the [plugin docs](https://zayne-labs-callapi.vercel.app/docs/plugins).

**Breaking changes**

- 🚪 There is no root import. Import each plugin from its own path, such as `@zayne-labs/callapi-plugins/logger`
- 🎚️ In the logger, a specific `enabled` setting wins over a general one, so `onValidationError: false` works alongside `onError: true`

**New**

- 🔐 Auth: attaches the token, shares one refresh between failed requests and reports an expired session once
- 🔔 Notify: shows errors and successes through any toast library
- 💾 Cache: supports stale-while-revalidate and custom stores
- 📤 Upload Progress: tracks upload progress in every browser
- 🏷️ The logger's `ConsoleLikeObject` type is exported

**Fixes**

- ⏱️ The logger shows the request duration even when `onRequest` logging is off
