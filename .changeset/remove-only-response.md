---
"@zayne-labs/callapi": minor
---

🔥 Removed the `onlyResponse` result mode, since CallApi had already read the body of the `Response` it returned, so `.json()` failed. Use `resultMode: "fetchApi"`, which returns the `Response` unread
