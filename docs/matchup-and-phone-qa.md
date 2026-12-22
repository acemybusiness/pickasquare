# Pick A Square v1.9.0 — matchup and phone corrections

The previous portable preview deliberately loaded a locked sample board and intercepted score requests with invented events. It was unsuitable as a working copy. The replacement starts blank, supports normal board editing and local saves, and uses the actual score provider. It contains no synthetic startup board, Next Score button or fake score fetch override.

## Behavior

- Creator-owned boards keep sport, league, team labels and game date editable after squares/numbers lock. Guest setup remains read-only. Changing these details does not alter the board cells or axes. The matching Worker metadata update preserves these edits on completed boards.
- Clear Matchup removes the teams, dates, game selection and old winner history. A more recent explicit clear cannot be replaced by older remote labels. Late score responses are ignored after the lookup context changes.
- Calendar buttons work through an in-app calendar on the main date and score-check date as well as photo import and schedule search. Editing either main/check date synchronizes the other for the owner.
- Find Matchup defaults to the phone-local Monday–Sunday week when no date is entered, or the selected date when one is present. This Week resets the search to the current phone week. The search offers day/week scope, league selection, and an optional filter for the typed team names or both team names present in the board title. Ambiguous games and top/side orientation require an explicit choice.
- Selecting a schedule result supplies both full team names, the correct league and its actual game date in the phone timezone. Explicit dates support past games. Results use phone-local times; provider-day requests are converted to Eastern time only for ESPN's query boundary.
- ESPN rejects the tested range query with HTTP 400. The replacement fetches individual provider dates with at most three concurrent requests, caches successful schedule days for 45 seconds, deduplicates game IDs, and refreshes current scores explicitly through Check Game. Defaulting to one league avoids unnecessary all-league requests.
- Football, basketball, hockey, soccer and baseball have schedule/score adapters. Basketball/other play feeds are sorted by sequence. Football bundles split using explicit conversion details. Unsupported or inconsistent play histories retain prior results with a visible warning; they are never filled by guessing. Soccer own-goal histories lacking cumulative provider scores and inconsistent corrected play snapshots remain examples requiring further provider detail.
- Toasts appear at the top above the footer, wrap to fit the screen, remain visible for 6.5 seconds and have a dismiss button. An AMB Featured back link is included.

## Working copy and packaging

The standalone working copy is a separate local-only profile with its own storage namespace. Boards save in the browser used to open it. Public online sharing remains a function of the hosted app. No existing live deployment, DNS, creator keys or live boards were changed.

Run `npm ci`, `npm run package:release`, `node scripts/build.mjs editions/pick-a-square-local.json dist/local`, `node scripts/package-release.mjs dist/local/web dist/local-release`, and `node scripts/portable-copy.mjs dist/local-release <output.html>` with Node 24 to reproduce the minified and portable builds.

Editable source and normal builds are retained. The separate release script minifies browser JavaScript/CSS without source maps. This reduces delivery size and readability; browser code remains inspectable. This is a web build; a native Android APK, native compilation and code signing are not included. Existing board ownership checks remain in the server Worker.

## Verification

`TZ=America/New_York npm test` passed, including the newly added finder tests, scoring-history tests, existing feature/board tests, photo alignment/modes/number handling, matchups, player picking, sharing, and two-edition database isolation. Fixture corrections preserve the production behavior: creator editions open foreign boards in guest mode, read operations use the Worker's POST adapter, storage keys use the edition namespace, and a requested single date excludes matches on other dates. Creator-isolation assertions now exercise missing credentials and a second creator being denied save/delete access.

Chrome verified the portable minified copy: calendar selection, schedule selection and automatic date, real archived Seahawks/Rams scoring history (21 changes, including two-point conversions), clearing the labels and score history, and a top-positioned dismissible message. A 390 × 844 iframe rendered the app with no horizontal overflow and a usable calendar. A physical Android content-URL launch has not been independently tested here.

Production remains unchanged. The files are saved on GitHub review PR #1 and in a versioned complete backup.


## v1.9.1

One icon-driven calendar replaces the native/custom duplicates; Check Game uses the main game date. The finder reuses the selected league, date, team aliases and placement instead of requesting them again. Scope uses direct day/week buttons. Phone name entry is aligned beside the sport artwork. Portable packaging embeds unquoted CSS URLs and dynamic artwork/model resources, and its actual downloaded HTML is now included in regression testing. The portable regression verifies all sports art, bundled handwriting data, save/load, image sharing, 25-square completion, locked metadata editing and local deletion without board-server requests; UUID creation also works when randomUUID is unavailable. Prior read-only production deployments remain unchanged.


## v1.9.2 printed matchup

PNG exports place the top team above its numbered columns and the side team beside its numbered rows. If a sports board has missing teams, PNG and Share PNG ask for the missing labels once, preserve top/side orientation, and remember them with the saved board. Exporting the active saved card uses visible edits even before the autosave timer completes. Existing picks, colors, and original drawn numbers stay intact. Verified the actual portable HTML, PNG layout, saved metadata, and full regression suite using synthetic boards.


## v1.9.3 photo import occupancy

Orange digital tiles with pale names were being mistaken for empty highlighted paper. Recognize bright center lettering on a mostly highlighted-color background before applying the dark handwriting test. Keep actual empty dark tiles and yellow paper highlighter handling. Synthetic coverage includes short/long names on seven digital colors in PNG and JPEG; private local validation of the supplied original checks all 100 cells through rectification/review, including the formerly omitted cell. No user images or board data are committed.


## v1.9.4 shorter photo import and local update

Review squares, then Save/Update: detected grid settings are folded away, original numbers are read automatically when supported, and corrections stay available without showing duplicate number-entry rows. Teams, date, price and event name entered on the board carry into import; a failed label scan does not ask for names already entered. Unchanged re-reads retain the final confirmation; edits to axes or teams invalidate it. Validation clears immediately while editing.

The local edition offers an explicit Update saved board destination and a shortcut for a matching name. Updating preserves the selected record identity instead of creating a duplicate, rejects a photo with a different board size, and saves/verifies the reviewed cells and original axes. The save action remains reachable while scrolling. Hosted/shared records are not eligible for this local replacement flow.

Verification: full existing regressions, dedicated import/update DOM regression, actual portable HTML update/save tests, and a local original-image check of all 100 cells and both axes with ambiguous-digit OCR responses simulated. Browser preview could not reach the execution workspace; no real-phone or live-site verification is claimed. User images and data stay outside the repository and backup source.


## v1.10.0 5 SQ preset

New → 5 SQ (or Game Type → 5 SQ) accepts five distinct names, assigns exactly 20 squares each on a 100-square board, spreads each person across every row and column, sets $1 per square for a $100 total, draws the axes once, and verifies the completed save. The game type is remembered with the board; legacy boards named 5 Square are recognized when loaded. Other boards retain standard scoring.

Check Game displays only Halftime (cumulative Q2) and Final (completed game total including overtime). Unfinished games and missing linescores do not produce invented winners. The every-score history is hidden and its extra summary fetch is skipped for 5 SQ. PNG summaries use the same two milestones. Mode metadata is carried through local storage, sharing and backend merges, with stale changes rejected.

Validation: full regression/edition isolation suite, dedicated 5 SQ allocation, saved reload, boundary/OT, pending/missing score, backend metadata and PNG tests, plus the actual bundled portable HTML flow. Tests use synthetic names and events. No live boards or hosting changed.


## v1.10.1 readable photo winner names

Result cards show the original winning name image for imported photo squares instead of the row/column placeholder. This uses the saved photo without guessing or OCR and preserves typed-name result cards. Photo winner ribbons sit at the top edge so they do not cover the name. Stronger gold light-up frames identify the winning square, with reduced-motion support. Winner PNGs show the same name image and keep the ribbon above the name on the original grid; name strips retain their aspect ratio.

Validation: full regression suite, dedicated photo winner DOM/native PNG test, synthetic visual PNG inspection, changed-result highlight cleanup, and actual bundled portable HTML tests. Original claims, image references, saved numbers and ownership were not changed.


## v1.11.0 configurable winner rules and completed football scoring

Each board offers How are winners chosen?: end of each quarter, halftime plus final, or every score change. 5 SQ defaults to halftime/final but can use another choice. The selected rule persists through saves, imports, layout copies, backend metadata and sharing. Rule changes do not move names or numbers. Only every-score games request and show scoring history; their current winner card shows the latest confirmed change.

Football history combines a touchdown and successful extra point into one 7-point award, confirms a 6-point award after a missed/failed try or a completed game, and keeps successful two-point conversions separate (6 then 8). Field goals and safeties remain distinct. A touchdown awaiting its conversion outcome is provisional and gets no award yet. Missed tries found in non-scoring details resolve the pending touchdown. A blocked-punt touchdown is not confused with a blocked extra point. Duplicate refreshes replace a normalized history rather than creating extra awards. Old split TD/PAT histories require a fresh Check Game before use.

Validation: full regressions, per-board rule and backend/guest persistence, every-score history roundtrips, pending/missed/successful/bundled try fixtures, two-point conversions, field goals, safeties, stale metadata/history guards, and the actual portable HTML flow. Tests use synthetic game data; no live customer boards or hosting changed.
