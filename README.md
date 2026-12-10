# Pick A Square

This edition derives from the v4.9.4 preserved source snapshot at commit
`5771b29d2b35e216e8c07c18df8ad3bb8811d6e3`. The application contains no imported boards.

## Build and test

Run `node scripts/build.mjs` with Node 24. The web files are in `dist/web`.
For a full regression run, install the test dependencies with `npm ci --prefix tests`
and run `npm test`. The integration run uses two empty SQLite databases with the
same migration and SQL used by the deployed worker. Bob's profile is a test fixture.

## Create an independent edition

1. Copy the source into a new repository, excluding Git metadata, `dist`,
   `node_modules`, and the original hosting project ID.
2. Copy the edition JSON. Supply a new slug, Android package ID, names, four
   colors, logo PNG and a 512 × 512 icon PNG. Update the default profile in
   `scripts/build.mjs` to the new file. The asset paths are relative to the profile.
   Keep `origin` unset for same-origin Sites hosting. Use `"theme": "neon"`
   for the purple and gold style and optionally provide a `splash` WebP. The `sportBackdrops` map accepts
   WebP images for football, hockey, soccer, basketball, and baseball.
   Omit those options for the base style.
3. Register a new Site and use its project ID in `.openai/hosting.json`.
   Keep the `DB` binding so Sites provisions a fresh database for that project.
   Apply the checked-in migration and deploy the generated worker. Do not
   copy board data, deployment settings, or credentials between editions.
4. Run the regression and two-edition isolation tests against the source template.
   Verify the hosted edition's own health endpoint and check a share link using
   only synthetic data on the new edition.

Hosted board sharing requires guests to have access to the Site. The initial
site is owner-only. Before using unrestricted public access, add separate
board-owner authorization for save, photo upload, listing and deletion.
The build emits a distinct Capacitor configuration. A native APK is not part
of the web deployment.
