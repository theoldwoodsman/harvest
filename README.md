# Harvest

A dark-by-default, installable meal planner for iPhone and desktop. Vanilla HTML, CSS and JavaScript. No build step or runtime packages.

## Start here

1. Open the published HTTPS address in Safari. On iPhone choose **Share → Add to Home Screen**, enable **Open as Web App** if offered, and tap **Add**.
2. Open Harvest online once and wait for **Ready offline**. Try an offline reload before relying on it away from home.
3. Enter days, people, meals and calorie preferences. Choose meals and edit individual **eat** and **freeze** portions.
4. Optionally press **Fill plan with selected meals** to distribute portions across every planned meal. Review each day and open the grocery list.
5. Export a JSON backup under **Settings & backup**. Export again before updates, switching browsers, clearing site data or reinstalling.

Each meal portion is one individual serving. Total cooked portions are eat + freeze, across the entire plan. Freezer portions follow eat portions until manually overridden. Resetting the freezer default resumes that relationship. Grocery quantities include both. Calories in the daily schedule include only the scheduled eat portions, split evenly across people.

## Share with your spouse

The included `config.mjs` points to the Harvest Supabase project. It contains only a public publishable key, never a secret or service-role key. All tables have direct client access revoked and RLS enabled. Narrow server functions check authenticated membership for every read/write.

**One-time account setup, without an email service:** The project owner opens the Supabase dashboard → Authentication → Users → Add user → Create new user. Each person enters their own email and a unique password, leaving **Auto confirm user** checked, then creates their account. This administrative form does not send email. Never put passwords in chat, source files or this repository. Do not give your spouse project-administrator access; she needs only an app account.

1. On your device open **Our household**, sign in, and choose **Create our household**. This uploads your local plans and custom recipes to the private database.
2. Send the displayed invite code privately to your spouse. Do not commit it to GitHub.
3. She installs the same app, signs in with her own account, pastes the invite code and joins. Joining first saves a local recovery copy, then replaces that device's meal data with the household's. Export the recovery copy from Settings whenever you want a separate file.
4. A previously enrolled device can use **Open my existing household** after signing in. This also saves a local recovery copy and replaces its local meal data.
5. Leave both apps open and online to see edits arrive, normally within about 6 seconds. Offline edits wait locally. Separate edits are merged; overlapping fields require a choice under **Our household**.

The household is limited to two accounts. The owner can replace an unused invite; this does not remove an existing member. Signing out disconnects a device and keeps its local copy. There is no in-app member removal or account deletion in v1; the project owner administers those in Supabase. Export before administrative changes.

Email signup and password recovery are disabled in the default UI. Supabase's built-in email service is restricted to project-team recipients and is unsuitable for general household onboarding. Password loss requires the project administrator to assist using Supabase's supported recovery options. To add email flows later, configure custom SMTP, redirects, and a complete tested recovery screen before enabling `EMAIL_SIGNUP_ENABLED`. Do not disable email confirmation globally as a shortcut. See [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp).

Both phones may alternatively sign into the same Harvest account. Create the household once; on the second phone choose **Open my existing household**. No invite is needed when both phones use the same login.

## What stays private

- **Local mode:** Meal plans and recipes are stored in this browser's localStorage. Clearing storage can remove them. Safari and an installed home-screen app may have separate storage; use export/import to transfer.
- **Shared mode:** Plans, groceries, preferences and custom recipes are uploaded to the household's Supabase database. Both members can edit. The project owner can administer the data. Transport uses HTTPS; household data is not end-to-end encrypted. Theme and active-plan choice remain local.
- **Public GitHub code:** App files, starter recipes and the publishable key are public. They contain no personal meal data, account passwords, tokens or invite codes. Auth session tokens stay in browser storage and are excluded from JSON backups.
- **Online discovery:** Only an explicit Search sends search words and ordinary connection data to Forkify. No plans or saved dietary preferences are included. Pressing Review & save fetches that recipe's details. No remote images or trackers are loaded.
- **External links:** Opening store searches or recipe sources sends a normal web request to that provider. Search links are not live inventory, price checks or verified product matches.
- **Backups:** JSON downloads contain meal information; store privately. They are not encrypted and never include account credentials.

## New meals from the internet

**Find meals online** uses the [Forkify v2 search API](https://forkify-api.jonas.io/v2). Its documented read endpoints require no API key and support a limited set of meal/ingredient queries. It is an external learning-oriented recipe index, without a production availability promise. Publisher links can be old or broken.

Results include titles, source links, servings and ingredient amounts, which may be incomplete. Review before saving. This API does not provide full cooking instructions, nutrition, diet certification or freezer guidance. Harvest leaves missing values unknown rather than inventing them. Enter instructions or your own notes for offline cooking. Saved source links still need the internet. Arbitrary recipe-page scraping and AI generation are not implemented.

## Recipe and shopping limits

The 12 original starter recipes are generated and have not been kitchen-tested. Calories are broad estimates based on typical ingredients, not independently verified or appropriate for medical nutrition decisions. Always review labels and food handling. Allergy warnings use limited text matching and cannot establish safety. Budget, preferred cuisines, notes and minimal-processing preferences are saved guidance; there is no price optimization or processing certification.

Ingredients are scaled by total cooked portions / recipe base servings. Consolidation combines exact normalized names only. Equivalent US volume units convert to ml and mass units to g; volume is never guessed from mass. Unknown amounts and units stay flagged/separate. Cups are US cups. Imported unnamed units are `unspecified`. Quantities are ingredient requirements, not grocery package recommendations. Different ingredient descriptions may remain separate and need human review.

Standard food handling links are included in-app: [FoodSafety.gov temperatures](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures), [USDA leftovers](https://ask.fsis.usda.gov/article/How-do-I-handle-leftovers-safely). Freeze portions intended beyond 3–4 refrigerated days promptly; a seven-day plan is not a seven-day refrigeration recommendation.

## Run locally

From this directory:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://localhost:8080/`. Local tests also run under `/harvest/` by serving the containing directory. Opening `index.html` directly as a file is not supported. Offline installation needs HTTPS or localhost, and a successful first cache. Safari/iOS installation and storage depend on the device and OS.

## Publish with GitHub Pages

Use the existing repository **theoldwoodsman/harvest**, branch **main**. Put the *contents* of this folder at the repository root, preserving `icons/` and `tests/`. Do not add personal JSON backups or files from the build workspace's `work/` folder. No Copilot license is needed.

Set repository **Settings → Pages → Deploy from a branch → main → / (root)** and save. Wait for GitHub's actual deployment URL. Open the site, verify the manifest/icons load, and wait for Ready offline. All app paths are relative, so the project path `/harvest/` works. `.nojekyll` keeps static assets untouched.

## Update the app

1. Back up your household data. Change the source locally and run syntax, functional, offline and synchronization checks appropriate to the change.
2. Bump `VERSION` in `service-worker.js` for **every app-shell change**, including recipe/config/CSS changes. Keep cache names under `harvest-shell-`. Update visible version labels and package metadata too.
3. Publish the changed files to `main`. GitHub Pages rebuilds at the same address.
4. Each device opens online. A new worker caches the complete shell and waits. Harvest shows **A new version is ready**. **Update & reload** saves a local recovery copy, activates the cached update, and reloads. Separate JSON downloads happen only when you explicitly choose an export button for these flows.
5. The update deletes only old app-shell caches, never localStorage. Schema changes need explicit migrations and backward-compatibility planning; do not silently change the schema or remove recipe IDs in a future release.

The worker never caches external grocery, recipe or authenticated API requests. All app-shell files are cached together; navigation uses that installed shell. Updates are explicit to avoid swapping code while someone is editing. Browsers can delay update checks and one device can stay on an older version until online. New household features must remain compatible with old clients or require a schema migration.

## Database setup and operation

`household.sql` documents the schema already installed in the Harvest project. For a different **new** Supabase project, run it once in the SQL editor, obtain its URL and publishable key, and update `config.mjs`. Do not rerun CREATE TABLE statements on an existing database. Supabase Auth issues and refreshes sessions. Sharing uses authenticated REST RPCs, optimistic revision checks, and a client three-way merge. A 2 MB server document limit bounds household snapshots; backups allow up to 5 MB.

The database intentionally exposes SECURITY DEFINER RPCs to authenticated users, with a fixed empty search path and explicit auth/membership checks. Direct table grants are revoked and no table-access policies are granted. Supabase's advisor reports the authenticated callable functions and tables with RLS/no policies; these are intentional for this RPC-only design, not a claim that the advisor is silent. See [function advisor guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

Free-plan quotas and pauses are controlled by Supabase. Low-activity projects can pause; the offline copy continues working, while sharing waits for service restoration. See [free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing). Maintain JSON backups independently of hosting.

## Tests and files

Run `npm test` with Node.js 20+; no npm install is required. `tests/core.test.mjs` covers quantities, scaling, plans, backup validation and merge behavior. `tests/household-authorization.sql` is an administrator-run integration test that rolls back its synthetic users and data.

```
harvest/
├── index.html
├── app.js
├── core.mjs
├── recipes.mjs
├── sync.mjs
├── config.mjs
├── styles.css
├── manifest.webmanifest
├── service-worker.js
├── icons/
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-512.png
│   └── apple-touch-icon.png
├── household.sql
├── tests/
│   ├── core.test.mjs
│   └── household-authorization.sql
├── package.json
├── README.md
└── .nojekyll
```

Freezer inventory, pantry tracking, price/package recommendations, AI generation, notifications, background iOS sync, automatic recipe-page import, and verified nutrition are future work.
