# Multiple games from one completed board — v1.12.0

In Saved Boards, choose **Create Games from This Board** on a full board. Choose a sport, league and game date. All games on that phone-local date are selected by default; uncheck games you do not want. Each game shows its team-on-top selection before creation. Tap **Create N Boards** once.

Each game is saved under its matchup name with a separate board ID, share token, date, teams and number rows. The copied boards keep the same name/photo, color and position in every square, square price and winner rule. Both number rows differ from the source and from the other games in the batch. Checked results and payment marks start fresh. The original saved board and the board on screen are unchanged.

Photo tiles are read once and stored under new references for each board, so deleting or exporting one game does not affect another. Saved names are made unique rather than overwriting a board. Repeating the same source/game selection on this device skips games already created. Results are verified in local storage before optional online sync; online failures retain the locally saved boards.

Schedule lookup requires a connection. An unavailable schedule or missing source photo shows an error instead of making an incomplete board. The calendar uses the existing single-icon picker and phone-local dates.

Validation uses synthetic matchups and a mixed typed/photo board. It checks three games, price/rule retention, original-square positions, independent photo references, independent IDs/tokens, nonrepeated digit rows even under repeated random input, per-game team orientation, skipped duplicates, unchecked games, name collisions, offline schedules and unavailable photos. Existing regression and portable checks remain in the test suite.
