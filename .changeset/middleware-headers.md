---
"@zayne-labs/callapi": minor
---

🧩 `next({ init: { headers } })` now also accepts a function that gets the current headers, so a middleware can add or remove one without dropping the rest, such as `Authorization`
