# Every-score-change winner history — v1.8.8

Check Game now loads an NFL scoring timeline alongside the existing quarter winners. Each scoring play awards the square matching the last digit of the top team's cumulative score and the last digit of the left team's cumulative score. A touchdown and a successful conversion are separate awards: 6–0 then 7–0 for an extra point, or 6–0 then 8–0 for a two-point conversion. A missed attempt creates no award. The opening 0–0 does not create an award. The history keeps each award even when a person wins several times.

The ESPN summary adapter checks game identity, team placement, cumulative totals and missing intermediate plays. When ESPN bundles a touchdown and conversion, the adapter uses the matching drive play's explicit pointAfterAttempt value to recover the two score changes. It rejects ambiguous bundles instead of guessing. A complete newer snapshot replaces old play history, including provider corrections; refreshes never append duplicates. Failed, incomplete or lagging responses preserve the prior history with a visible not-refreshed message and its last successful history-check time.

History lives in gameCheck.scoreChanges. The client and board Worker both sanitize it, and saved and shared boards restore it. Existing team placement, square owners, numbers, quarter cards, quarter highlights and quarter PNG exports remain in place. The new history appears in an expandable section under Check Game. This release does not add automatic background polling or payout calculations. Tap Check Game for a refresh. Guest refresh is local; the board creator's save updates shared history.

## Builder and release notes

Preserve scoreChanges, scoreHistoryStatus and scoreHistoryCheckedAt when personalizing or migrating editions. Deploy the matching Worker and frontend together for cloud persistence. Build both index.html and shared.html from template/index.html; do not edit only the generated root page. npm run build emits web assets and dist/server/index.js. This change is on a review branch; no production deployment or DNS change has been made.

## Verification

- node tests/score-changes.cjs: passes score matching for both orientations, 25/100 squares, missing numbers, duplicate events and refreshes, missing/malformed/wrong-game responses, separate and bundled touchdown/conversion cases, backend sanitization and inline JavaScript syntax.
- node tests/score-change-history.cjs: passes Check Game rendering, backend save/reload, shared-board display, unchanged picks/numbers, repeat refresh, offline preservation and incomplete-history rejection.
- Existing legacy-game-check.cjs and winner-image.cjs pass, including quarter result and PNG behavior.
- A real archived ESPN Patriots/Bills summary (event 401772922) was checked: nine provider scoring entries correctly expand to thirteen score changes using four explicit extra-point records, finishing at Bills 20, Patriots 23. Source: https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401772922
- The sample preview was exercised in Chrome: advancing a score adds one history entry; checking the same score again adds none.
- The broader existing features.cjs suite has eighteen failures on both the unchanged main snapshot 9d5b889 and this branch, with identical failure headings. They concern existing guest/Undo/version expectations. The full suite is not green; no production rollout is represented as approved.

The portable preview uses invented players and scores, an isolated local-storage namespace and a synthetic score provider. It is a demonstration of the actual app UI, not a live game or production connection.


## Current review build

v1.9.0 supersedes the locked sample preview and adds editable game metadata, phone-local date/week lookup, multi-sport adapters and release packaging. See matchup-and-phone-qa.md for current verification; its full regression run passed after updating obsolete edition and guest-navigation fixtures.

### v1.11.1 — photo winner PNG export

PNG winner cards and the grid now share the same hydrated export snapshot. Saved photo boards retain image references only; export resolves those references without changing saved claims, axis numbers, or the active board. Photo winner cards use larger name images and readable scores to match the live result cards.

The cached-photo regression reproduces the real download controller and an inactive saved-board export with two reference-only photo winners. It checks the rendered name colors, absence of the unavailable placeholder, and unchanged persistent records. The complete regression and portable HTML suites pass.

### v1.11.2 — compact score-change history

The score-change history uses three cards per row on phones and larger screens. Each card keeps the existing 16px winner and score type, the colored photo name, the play time, and winning digits. Play descriptions expand on demand so long scoring text does not stretch every card. Halftime/final cards and PNG layout retain their current presentation.

### v1.11.3 — halftime and end-of-game overview

Every-score mode shows Halftime and End of Game winner cards above the three-column scoring history, replacing the repeated last-score card. Pending results have a waiting message. The final card includes overtime and uses the completed game score; every scoring award remains in the history. Checking a completed game now explicitly retains its final total for this mode even if quarter lines are incomplete.

The winner-rule regression verifies both overview scores in an overtime fixture, absence of the repeated last-score label, unchanged scoring history, and unchanged picks and drawn numbers.

### v1.11.4 — phone-friendly score-change PNG

Every-score PNG exports use three compact winner cards per row, with one shared team heading and separate readable play, score, and winning-digit lines. Nine scoring results now need three rows instead of five oversized rows. Photo names remain visible and the full board retains its original numbers and claims. Halftime/final exports keep their two-card presentation.

The cached-photo export regression checks all nine scoring cards, name hydration, and the compact 1500 × 2694 image dimensions.
