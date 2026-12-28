---
"@zayne-labs/callapi": patch
---

🛡️ A header set to `undefined` is now left out of the request instead of being sent as the string "undefined". `objectifyHeaders` leaves these headers out too, and `baseHeaders` in a `headers` function is now typed as a plain object, so a header can be destructured out of it
