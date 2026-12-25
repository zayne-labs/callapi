---
"@zayne-labs/callapi": minor
---

✨ `retryDelay` functions now get the same context as `onRetry`, so they can follow a `Retry-After` header. Write `({ retryAttemptCount }) => ...` instead of `(attemptCount) => ...`

🛡️ Only `GET` requests, and the statuses `408`, `409`, `425`, `429`, `500`, `502`, `503` and `504`, are now retried by default, so a `POST` isn't sent twice and a `404` isn't retried. Use `retryMethods` and `retryStatusCodes` to change this
