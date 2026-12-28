---
"@zayne-labs/callapi": minor
---

🏷️ `InferAllMainRoutes`, `InferAllMainRouteKeys` and `InferInitURL` now take the result of `defineSchema` as one type argument, such as `InferAllMainRouteKeys<typeof apiSchema>`, instead of its `routes` and `config` separately
