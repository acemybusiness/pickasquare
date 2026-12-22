# Defensive engineering pass — v1.12.2

This pass applies to the Pick A Square working release. Existing live deployments and Matt’s app are unchanged.

## Changes

- Score-change labels in board ribbons are rendered as text nodes. Stored or provider-supplied angle brackets cannot become markup in these ribbons.
- The standalone HTML and hosted responses send a no-referrer policy so board URLs are not forwarded as referrers to external resources. Hosted JSON responses also send nosniff and no-store headers; hosted pages disable embedded objects and restrict base URLs.
- API bodies are read with a byte limit while streaming, with an early declared-size check. Oversized streams are cancelled. Invalid JSON returns a fixed error instead of parser details. Unknown actions are rejected before loading board rows.
- The service worker only caches app-shell paths. API requests, external resources and unrelated same-origin paths bypass the offline cache. Asset query strings share one canonical cache key instead of growing the cache with duplicate assets.
- Multi-game saves verify the complete batch with one IndexedDB read/write instead of repeating a full saved-list read/write for each created game. Exact saved records are compared during verification.

## Validation

Synthetic tests cover text-only label rendering, streaming and declared-size request rejection, invalid actions without database reads, response privacy headers, restricted cache paths, query-key reuse, batch save write count, existing creator/guest permissions and cross-edition isolation, photo imports, board duplication and offline portable functionality. No customer boards, keys, photos or payment records are used in tests or packaged backups.

## Scope

This is targeted implementation hardening and regression validation, not an independent penetration test or a guarantee against every possible security problem. The standalone copy stores boards on the device; the hosted Worker changes take effect only when that working release is deployed. The existing browser-based creator and share-link access model is retained.
