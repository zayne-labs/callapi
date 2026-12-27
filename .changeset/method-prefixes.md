---
"@zayne-labs/callapi": minor
---

✨ Added the `@head/` and `@options/` method prefixes, so every method `fetch` supports has one

🧹 `method` no longer suggests `CONNECT` and `TRACE`, since `fetch` refuses both. Any other string is still accepted
