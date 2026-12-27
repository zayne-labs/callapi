---
"@zayne-labs/callapi": minor
---

🧩 A route schema for `auth`, `headers` or `meta` no longer makes TypeScript ask for them on each call, since the client, a plugin or a hook can set them. They are still checked when the request runs
