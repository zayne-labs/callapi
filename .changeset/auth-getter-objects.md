---
"@zayne-labs/callapi": minor
---

✨ An `auth` function can now return a whole auth object, such as `{ type: "Basic", username, password }`, so the type can be chosen when the request is sent

🛡️ An `auth` schema now checks the value your `auth` functions return, instead of the functions themselves, and the header is built from its output
