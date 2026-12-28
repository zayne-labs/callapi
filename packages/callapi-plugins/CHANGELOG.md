# @zayne-labs/callapi-plugins

## 8.1.5

### Patch Changes

- Updated dependencies [0dfd60f]
- Updated dependencies [0dfd60f]
- Updated dependencies [0dfd60f]
   - @zayne-labs/callapi@2.5.0

## 8.1.4

### Patch Changes

- Updated dependencies [82559ac]
- Updated dependencies [82559ac]
   - @zayne-labs/callapi@2.4.0

## 8.1.3

### Patch Changes

- Updated dependencies [7a6ddd2]
   - @zayne-labs/callapi@2.3.0

## 8.1.2

### Patch Changes

- Updated dependencies [b3efb60]
   - @zayne-labs/callapi@2.2.0

## 8.1.1

### Patch Changes

- 9cb99de: 📝 The docs have moved to [callapi.zaynelabs.name.ng](https://callapi.zaynelabs.name.ng). The README links now point there, and both packages have more npm keywords
- Updated dependencies [9cb99de]
   - @zayne-labs/callapi@2.1.1

## 8.1.0

### Minor Changes

- 261ca73: ✨ Cache plugin: added `staleIfError`, which serves the last cached response when the server is down or the user is offline

   ✨ Cache plugin: added `getCacheInfo(response)`, which tells you whether a response came from the cache and when it was saved

### Patch Changes

- Updated dependencies [261ca73]
   - @zayne-labs/callapi@2.1.0

## 8.0.1

### Patch Changes

- Updated dependencies [99df396]
   - @zayne-labs/callapi@2.0.1

## 8.0.0

### Major Changes

- 477a9d8: Four new plugins, and support for CallApi v2. See the [plugin docs](https://zayne-labs-callapi.vercel.app/docs/plugins).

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

### Patch Changes

- Updated dependencies [477a9d8]
   - @zayne-labs/callapi@2.0.0

## 7.1.7

### Patch Changes

- Updated dependencies [20a6397]
   - @zayne-labs/callapi@1.16.5

## 7.1.6

### Patch Changes

- Updated dependencies [0238198]
- Updated dependencies [d5b2d26]
   - @zayne-labs/callapi@1.16.4

## 7.1.5

### Patch Changes

- Updated dependencies [45ad616]
   - @zayne-labs/callapi@1.16.3

## 7.1.4

### Patch Changes

- 5badab4: 📝 README: the install command now includes the peer dependencies `@zayne-labs/callapi`, `consola` and `@zayne-labs/toolkit-type-helpers`, which the logger needs at runtime. Also fixed the `definePlugin` import path and the logger docs link, and documented the `redact` option.
- Updated dependencies [5badab4]
   - @zayne-labs/callapi@1.16.2

## 7.1.3

### Patch Changes

- Updated dependencies [45f93e7]
   - @zayne-labs/callapi@1.16.1

## 7.1.2

### Patch Changes

- Updated dependencies [b4d4910]
- Updated dependencies [e52ae52]
   - @zayne-labs/callapi@1.16.0

## 7.1.1

### Patch Changes

- Updated dependencies [109af39]
   - @zayne-labs/callapi@1.15.0

## 7.1.0

### Minor Changes

- bfd60e1: ✨ feat(callapi-plugins): improve logger output with method-aware prefixes, status text, durations, better error formatting, and a new Vitest logger test suite

### Patch Changes

- Updated dependencies [bfd60e1]
   - @zayne-labs/callapi@1.14.2

## 7.0.1

### Patch Changes

- Updated dependencies [a6770b1]
   - @zayne-labs/callapi@1.14.1

## 7.0.0

### Patch Changes

- Updated dependencies [47bc462]
   - @zayne-labs/callapi@1.14.0

## 6.0.0

### Patch Changes

- Updated dependencies [a812e72]
   - @zayne-labs/callapi@1.13.0

## 5.0.6

### Patch Changes

- Updated dependencies [e0f9a8b]
   - @zayne-labs/callapi@1.12.6

## 5.0.5

### Patch Changes

- Updated dependencies [12c84c8]
   - @zayne-labs/callapi@1.12.5

## 5.0.4

### Patch Changes

- Updated dependencies [d5e18c1]
   - @zayne-labs/callapi@1.12.4

## 5.0.3

### Patch Changes

- Updated dependencies [4777b99]
   - @zayne-labs/callapi@1.12.3

## 5.0.2

### Patch Changes

- Updated dependencies [62c0c6d]
   - @zayne-labs/callapi@1.12.2

## 5.0.1

### Patch Changes

- Updated dependencies [de4a259]
   - @zayne-labs/callapi@1.12.1

## 5.0.0

### Patch Changes

- Updated dependencies [5bf8413]
   - @zayne-labs/callapi@1.12.0

## 4.0.46

### Patch Changes

- Updated dependencies [3033986]
   - @zayne-labs/callapi@1.11.46

## 4.0.44

### Patch Changes

- Updated dependencies [be2f46d]
   - @zayne-labs/callapi@1.11.44

## 4.0.43

### Patch Changes

- Updated dependencies [8aaff38]
   - @zayne-labs/callapi@1.11.43

## 4.0.42

### Patch Changes

- Updated dependencies [87b0a08]
   - @zayne-labs/callapi@1.11.42

## 4.0.41

### Patch Changes

- Updated dependencies [f2a6d3f]
   - @zayne-labs/callapi@1.11.41

## 4.0.40

### Patch Changes

- Updated dependencies [87156c1]
   - @zayne-labs/callapi@1.11.40

## 4.0.39

### Patch Changes

- Updated dependencies [07419a2]
   - @zayne-labs/callapi@1.11.39

## 4.0.38

### Patch Changes

- Updated dependencies [a0a5e05]
   - @zayne-labs/callapi@1.11.38

## 4.0.37

### Patch Changes

- Updated dependencies [5de1d27]
   - @zayne-labs/callapi@1.11.37

## 4.0.36

### Patch Changes

- Updated dependencies [35e973b]
   - @zayne-labs/callapi@1.11.36

## 4.0.35

### Patch Changes

- Updated dependencies [278c29d]
   - @zayne-labs/callapi@1.11.35

## 4.0.34

### Patch Changes

- Updated dependencies [b8147ce]
   - @zayne-labs/callapi@1.11.34

## 4.0.33

### Patch Changes

- Updated dependencies [584565d]
   - @zayne-labs/callapi@1.11.33

## 4.0.31

### Patch Changes

- Updated dependencies [8b4fe33]
- Updated dependencies [c3b60d0]
   - @zayne-labs/callapi@1.11.31

## 4.0.30

### Patch Changes

- Updated dependencies [026a76c]
   - @zayne-labs/callapi@1.11.30

## 4.0.29

### Patch Changes

- Updated dependencies [d49f07d]
- Updated dependencies [75163e4]
   - @zayne-labs/callapi@1.11.29

## 4.0.28

### Patch Changes

- Updated dependencies [91a8114]
   - @zayne-labs/callapi@1.11.28

## 4.0.27

### Patch Changes

- Updated dependencies [ffc4873]
   - @zayne-labs/callapi@1.11.27

## 4.0.26

### Patch Changes

- Updated dependencies [6f5b3f9]
- Updated dependencies [829431b]
   - @zayne-labs/callapi@1.11.26

## 4.0.25

### Patch Changes

- Updated dependencies [70487f8]
   - @zayne-labs/callapi@1.11.25

## 4.0.24

### Patch Changes

- Updated dependencies [8671045]
   - @zayne-labs/callapi@1.11.24

## 4.0.23

### Patch Changes

- Updated dependencies [78c1364]
   - @zayne-labs/callapi@1.11.23

## 4.0.22

### Patch Changes

- Updated dependencies [de2f92a]
   - @zayne-labs/callapi@1.11.22

## 4.0.21

### Patch Changes

- Updated dependencies [6782be6]
   - @zayne-labs/callapi@1.11.21

## 4.0.20

### Patch Changes

- Updated dependencies [8f2f684]
   - @zayne-labs/callapi@1.11.20

## 4.0.18

### Patch Changes

- Updated dependencies [165b969]
   - @zayne-labs/callapi@1.11.18

## 4.0.17

### Patch Changes

- Updated dependencies [ab889c8]
   - @zayne-labs/callapi@1.11.17

## 4.0.16

### Patch Changes

- Updated dependencies [dac80c9]
   - @zayne-labs/callapi@1.11.16

## 4.0.15

### Patch Changes

- Updated dependencies [5672cc7]
   - @zayne-labs/callapi@1.11.15

## 4.0.12

### Patch Changes

- Updated dependencies [6958f4f]
   - @zayne-labs/callapi@1.11.12

## 4.0.9

### Patch Changes

- Updated dependencies [89c1cef]
   - @zayne-labs/callapi@1.11.9

## 4.0.8

### Patch Changes

- Updated dependencies [f64dae5]
   - @zayne-labs/callapi@1.11.8

## 4.0.7

### Patch Changes

- Updated dependencies [1bcf35f]
   - @zayne-labs/callapi@1.11.7

## 4.0.6

### Patch Changes

- Updated dependencies [d5c0a35]
   - @zayne-labs/callapi@1.11.6

## 4.0.5

### Patch Changes

- Updated dependencies [63ecf19]
   - @zayne-labs/callapi@1.11.5

## 4.0.4

### Patch Changes

- Updated dependencies [8c31997]
   - @zayne-labs/callapi@1.11.4

## 4.0.3

### Patch Changes

- Updated dependencies [70ebf9e]
   - @zayne-labs/callapi@1.11.3

## 4.0.2

### Patch Changes

- Updated dependencies [8006bfc]
   - @zayne-labs/callapi@1.11.2

## 4.0.1

### Patch Changes

- Updated dependencies [f0b9575]
   - @zayne-labs/callapi@1.11.1

## 4.0.0

### Patch Changes

- Updated dependencies [3860cb7]
   - @zayne-labs/callapi@1.11.0

## 3.1.8

### Patch Changes

- Updated dependencies [ee21de9]
   - @zayne-labs/callapi@1.10.6

## 3.1.7

### Patch Changes

- Updated dependencies [8437089]
   - @zayne-labs/callapi@1.10.5

## 3.1.6

### Patch Changes

- Updated dependencies [1cd3367]
   - @zayne-labs/callapi@1.10.4

## 3.1.2

### Patch Changes

- edf52fb: feat(validation): add issueCause to ValidationError and improve schema validation
   - Add issueCause field to ValidationError to track validation failure source
   - Refactor schema validation to use full schema context
   - Update logger plugin to support basic and verbose modes
   - Fix package.json exports configuration
   - Update tests to include new issueCause field

- Updated dependencies [edf52fb]
   - @zayne-labs/callapi@1.10.3

## 3.1.0

### Minor Changes

- 1b53dd1: feat(logger): enhance logger plugin with granular control

   Add ability to control logging for specific events individually by making the `enabled` option accept either a boolean or an object with event-specific flags. Also added new `onValidationError` hook and bumped version to 1.1.0.

   chore: update dependencies across multiple packages

## 3.0.2

### Patch Changes

- Updated dependencies [c69f3d6]
   - @zayne-labs/callapi@1.10.2

## 3.0.1

### Patch Changes

- Updated dependencies [605af9d]
   - @zayne-labs/callapi@1.10.1

## 3.0.0

### Patch Changes

- Updated dependencies [e78a454]
   - @zayne-labs/callapi@1.10.0

## 2.0.9

### Patch Changes

- Updated dependencies [d393723]
   - @zayne-labs/callapi@1.9.12

## 2.0.8

### Patch Changes

- Updated dependencies [4a9fcdf]
   - @zayne-labs/callapi@1.9.11

## 2.0.7

### Patch Changes

- Updated dependencies [40c8a4e]
   - @zayne-labs/callapi@1.9.10

## 2.0.6

### Patch Changes

- Updated dependencies [fc435f4]
   - @zayne-labs/callapi@1.9.9

## 2.0.5

### Patch Changes

- Updated dependencies [b47396f]
   - @zayne-labs/callapi@1.9.7

## 2.0.4

### Patch Changes

- Updated dependencies [c2f7fea]
   - @zayne-labs/callapi@1.9.6

## 2.0.3

### Patch Changes

- Updated dependencies [5c6900d]
   - @zayne-labs/callapi@1.9.4

## 2.0.2

### Patch Changes

- Updated dependencies [7d4765f]
   - @zayne-labs/callapi@1.9.3

## 2.0.1

### Patch Changes

- Updated dependencies [991ac01]
   - @zayne-labs/callapi@1.9.2

## 2.0.0

### Patch Changes

- Updated dependencies [9627f3e]
   - @zayne-labs/callapi@1.9.0

## 1.0.10

### Patch Changes

- Updated dependencies [00c0d7f]
   - @zayne-labs/callapi@1.8.22

## 1.0.9

### Patch Changes

- Updated dependencies [9f3b938]
   - @zayne-labs/callapi@1.8.21

## 1.0.8

### Patch Changes

- Updated dependencies [1de63d3]
   - @zayne-labs/callapi@1.8.20

## 1.0.7

### Patch Changes

- Updated dependencies [6e259a6]
   - @zayne-labs/callapi@1.8.18

## 1.0.6

### Patch Changes

- Updated dependencies [ee7659d]
   - @zayne-labs/callapi@1.8.17

## 1.0.5

### Patch Changes

- Updated dependencies [03f69ce]
   - @zayne-labs/callapi@1.8.15

## 1.0.4

### Patch Changes

- Updated dependencies [360b0b7]
   - @zayne-labs/callapi@1.8.12

## 1.0.3

### Patch Changes

- Updated dependencies [4864919]
   - @zayne-labs/callapi@1.8.10

## 1.0.2

### Patch Changes

- Updated dependencies [9d8f72d]
   - @zayne-labs/callapi@1.8.3

## 1.0.1

### Patch Changes

- Updated dependencies [3a150ba]
   - @zayne-labs/callapi@1.8.2

## 1.0.0

### Patch Changes

- Updated dependencies [7da7707]
   - @zayne-labs/callapi@1.8.0

## 0.0.3

### Patch Changes

- Updated dependencies [eb629cf]
   - @zayne-labs/callapi@1.7.18

## 0.0.2

### Patch Changes

- Updated dependencies [434dec2]
   - @zayne-labs/callapi@1.7.15

## 0.0.1

### Patch Changes

- ce8ba66: ➕ feat(logger): add consola integration for improved logging capabilities
- Updated dependencies [ce8ba66]
   - @zayne-labs/callapi@1.7.14
