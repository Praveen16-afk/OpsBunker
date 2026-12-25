# OpsBunker · Work entries, tags and projects

For a single Render service backed by Neon, follow the [production setup guide](docs/deployment/README.md). The root Dockerfile builds React and ASP.NET Core together. The [Blueprint](render.yaml) tracks main and waits for CI. Development still uses the local Vite proxy.

The React client authenticates one owner through the .NET 10 API with ASP.NET Core Identity and PostgreSQL. Projects and work entries persist in PostgreSQL. The workspace starts with no sample projects, work entries or activity.

## Owner settings

Open [Settings](http://127.0.0.1:5174/settings) to view the owner email and join date, change the display name, select Dark, Light or System, choose a time zone and set working days. Choose **Save changes**. The header theme switch saves a light or dark preference immediately. System follows device appearance. Only appearance is cached locally for the sign-in screen.

New owners start with Dark, Asia/Kolkata and Monday through Friday. The `AddUserSettings` migration preserves each existing owner's time zone. Apply the [reviewed migration and grants](#reviewed-native-migrations) before running the updated API. Work dates remain calendar dates. The time zone sets today, new entry defaults, timestamp displays and report boundaries. Reporting weeks stay Monday–Sunday. Working days affect schedule counts and off-day hints. All logged time still counts, even on days off. Historical schedule counts use the current preference.

| Owner-only endpoint | Contract |
| --- | --- |
| `GET /api/settings` | Account identity, display name, preferences and UTC timestamps |
| `PUT /api/settings` | Send `displayName` (1–80 characters), `theme` (dark, light or system), `timeZone` (IANA or UTC) and `workingDays` (one or more distinct integers, Monday 1 through Sunday 7). Include the returned `updatedAt` to reject stale edits with 409. |
| `POST /api/settings/password` | Send `currentPassword` and a different `newPassword` (6–128 characters under the current Identity policy). Returns 204 on success. Limited to five attempts per IP per minute. |

Writes require a fresh CSRF token in `X-CSRF-TOKEN` from `GET /api/auth/csrf`. Identity checks the current password, updates the password hash and security stamp, and refreshes the current session. Other sessions lose access on their next request. **Sign out** revokes all sessions.

### Test settings locally

The local test project uses the [disposable PostgreSQL fixture](#verify-the-restore-command-locally) on 55435. The optional Playwright run also needs Chrome, the installed client dependencies and free loopback port 5197. Check listeners, port exclusions and Docker mappings before starting. It launches its own API on a dynamic loopback port, changes only a synthetic owner's password and removes its test download.

```powershell
try {
    $env:OPSBUNKER_SETTINGS_BROWSER = '1'
    dotnet test server/OpsBunker.Tests -c Release --filter "FullyQualifiedName~SettingsTests"
} finally {
    Remove-Item Env:OPSBUNKER_SETTINGS_BROWSER -ErrorAction SilentlyContinue
}
```

## Projects

Open [Projects](http://127.0.0.1:5174/projects) after signing in. Choose **New project**, enter a name and start date, choose a status and save. Reload to check persistence. Search by name, organization alias or description and filter by status. Select a row to open its details, or use its action menu to edit, archive or confirm deletion. Restore an archived project by editing its status. Project totals include saved entries. Choose View entries to open the project history. Archive preserves history and removes the project from quick entry. Use only permitted, non-confidential aliases and descriptions.

All six operations require an authenticated owner. For writes fetch GET /api/auth/csrf while signed in and pass requestToken in X-CSRF-TOKEN. See [Scalar](http://127.0.0.1:5280/scalar/v1) for the schemas.

| Method | Path | Success |
| --- | --- | --- |
| GET | /api/projects | 200 with items, page, pageSize, total. Optional archived=true or false. Defaults to all statuses, page 1, 25 per page, maximum 100. |
| POST | /api/projects | 201 with the project and Location |
| GET | /api/projects/{id} | 200 with the project |
| PUT | /api/projects/{id} | 200 with replaced details |
| PATCH | /api/projects/{id}/archive | 200 with the archived project. No body required. |
| DELETE | /api/projects/{id} | 204 when unreferenced |

POST and PUT require name (up to 120 characters), startDate (YYYY-MM-DD) and status (Planned, Active, OnHold, Completed or Archived). Optional fields are description (2000), organizationAlias (120) and endDate. Omitted optional fields clear on PUT. IDs, ownership and UTC timestamps are server-managed. Date ranges are inclusive. Expect ProblemDetails with 400 for invalid input or CSRF, 401 for anonymous requests, 404 for unknown or inaccessible IDs and 409 for duplicate trimmed case-insensitive names or blocked deletes.

PostgreSQL rejects project deletion while it has work entries. The API returns 409. Archive the project to retain its history, or move or delete its entries first.

## Work entries and technology tags

Open [Work entries](http://127.0.0.1:5174/entries) to search saved work and combine an inclusive date range, project, technology, category, sensitivity and evidence availability. On a phone, expand **Filters**. Choose a date or duration order, remove individual chips or choose **Clear filters**. Changing a filter resets pagination. The list defaults to ten entries per page. Click a row to see the full entry, edit it or confirm deletion.

Press **Ctrl+K** or **Cmd+K** anywhere in the workspace to search entries, projects and actions. Use the arrow keys and Enter to open a result, or Escape to close. The dialog displays up to six entries and links to the complete result list. List filters, including typed search terms, appear in the URL and can remain in browser history. Keep keywords non-confidential and avoid logging query strings.

Use **Quick entry** on the dashboard or **New entry** on the list. The form starts with an available project, today in the owner's configured time zone, one hour and Private sensitivity. Adjust the project and duration as needed, add a title and description, then choose **Save entry** or press Ctrl/Cmd+Enter. Minutes range from 0 to 59 and the combined duration must be 1–1440 minutes. To add a technology, select a matching suggestion or type a new tag and press Enter. Expand an optional section to capture an outcome, impact, blockers, learnings or next steps.

### Dashboard analytics

Open the [dashboard](http://127.0.0.1:5174/dashboard) to review logged time and recent tasks. Use the arrows on **Weekly activity** to change weeks and **This week** to return. The cards stay on the current reporting period. Select a row under **Time by project** to open its entries.

- `GET /api/dashboard/overview` uses the owner's local date (Asia/Kolkata by default). Totals use work dates for today, the current Monday–Sunday week and the calendar month. The response includes all-time and current-week entry counts, active projects, evidence coverage, five recent entries, technology usage and all-time project totals. Historical time stays included when a project is archived.
- `GET /api/dashboard/activity` returns seven daily minute and entry counts, including zero days. An optional date such as `?weekStart=2026-04-06` selects the week containing that date. Both endpoints require the owner session.
- Each distinct technology on a task counts once. The chart shows each technology's share of tag uses. Evidence coverage is the percentage of all entries with at least one reference, rounded to two decimals. Empty workspaces show 0%. The Evidence shortcut opens the filtered list.

## Evidence references

Choose **Add evidence reference** on a new entry to save a reference with the entry, or open an entry and choose **Add reference** as needed. Each reference requires permission and a label. Keep notes, IDs and links free of confidential details. The app displays links as text and never fetches them. Deleting an entry removes its references. File uploads remain disabled.

Use authenticated `GET` (paginated) and `POST /api/entries/{id}/evidence`, or `DELETE /api/entries/{id}/evidence/{evidenceId}` to remove one reference. Writes require the CSRF header. Send `type` (PullRequest, Commit, Ticket, Documentation, Feedback or General), `label`, `permitted: true` and optional `url`, `externalReference`, `description`. The same object is accepted as `initialEvidence` on entry creation only. Use HTTPS URLs without credentials, query strings or fragments. Only confirm permission if your organization allows recording this information.

### Reports

Open [Reports](http://127.0.0.1:5174/reports) to review the current week, a calendar month or an inclusive custom range. Use the arrow buttons to move by one week, one month or the length of the custom range. Expand a project to inspect its dated tasks. Select an entry to check its source.

- `GET /api/reports/weekly?startDate=2026-04-08` selects Monday April 6 through Sunday April 12. Omitting the date selects the current week in the owner's time zone, which defaults to Asia/Kolkata.
- `GET /api/reports/summary?from=2026-04-01&to=2026-04-30` requires both dates in ascending order. A single day is valid. The monthly view uses this same endpoint.
- Reports use work dates. Every entry contributes its integer minutes once. The response gives total minutes, whole hours and remaining minutes, distinct active days, project time shares and tag counts. Each evidence reference counts, even if multiple references belong to one entry. Empty periods return zero totals and empty lists.
- Accomplishments are entries with a recorded outcome or impact for the owner to review. Source wording is preserved. No completion status or new accomplishment is inferred. Blockers, learnings and next steps include only saved notes.

Both operations require the owner session. Reports are generated on demand. **Copy report** copies plain text including private entry titles, project names and notes. Review authorization before sharing. Evidence counts are included without reference details or URLs. No automated sending, AI or external report service is involved.

### Download your data

Open [Settings](http://127.0.0.1:5174/settings) for a full private backup or [Reports](http://127.0.0.1:5174/reports) to export the selected period. Choose a format, optionally select dates and a project, review the scope, check the confirmation and choose **Download**. Clearing both dates and choosing **All projects** includes the entire workspace in JSON. Any filter makes the JSON file a partial export.

- **Private JSON** uses `GET /api/export?format=json`. Schema version 1 includes a UTC export timestamp, filter scope, time zone, theme, working days, projects, work entries, tags, entry-tag links and evidence references. IDs and timestamps preserve relationships. Unfiltered backups include archived and empty projects and unused tags. Saved preferences take precedence over the legacy `X-OpsBunker-Theme` header. Identity, credentials, cookies, application configuration and search indexes are excluded. The file is unencrypted. Store it in an encrypted location.
- **Professional Markdown** uses `GET /api/export?format=md`. It groups only Shareable Sanitized entries by project and work date. It includes project names, titles, time, tags, outcomes, impact and learnings. Entries with recorded results are marked for accomplishment review. Evidence is off by default. Authorize `includeEvidence=true` only if every selected reference may be shared. This adds labels and simple identifiers, omitting reference URLs and descriptions. Check the text against your organization's policy before external use. Classification alone cannot verify the contents of a note.

Both formats accept independent inclusive `from` and `to` dates (YYYY-MM-DD) and an optional `projectId`. Example — `GET /api/export?format=md&from=2026-04-01&to=2026-04-30`. Requests require an owner session. Invalid filters return 400. Unknown or inaccessible projects return 404. Recognizable credential patterns and unsafe evidence URLs in a backup block the download with 422. The checks cannot recognize every secret in free text. Never enter credentials or restricted data.

For recovery instructions, see [Private JSON backup and restore](#private-json-backup-and-restore).

### API verification

Use [Scalar](http://127.0.0.1:5280/scalar/v1) with the authenticated session and CSRF header described below. Keep work descriptions generic and permitted.

| Method | Path | Success |
| --- | --- | --- |
| GET | /api/entries | 200, newest work date then descending ID |
| POST | /api/entries | 201 with the entry and Location |
| GET | /api/entries/{id} | 200 with the saved entry and tag names |
| PUT | /api/entries/{id} | 200 after replacing writable fields and tags |
| DELETE | /api/entries/{id} | 204. Removes links and preserves reusable tags |
| GET | /api/projects/{id}/entries | 200 with one project's entries, including archived history |
| GET | /api/tags | 200 with reusable tags ordered by normalized name |

Lists return `{items, page, pageSize, total}` with the filtered count before paging. The API defaults to page 1 and size 25. Use pages 1–1,000,000 and sizes 1–100. Both entry lists combine the following restrictions.

- `q` accepts up to 100 characters. All words must match across the title, description, outcome, impact, learnings or technology tags. PostgreSQL uses its simple full-text configuration with a stored GIN-indexed vector. C# and C++ have distinct searchable spellings. Use complete words.
- `from` and `to` are inclusive work dates. Use `projectId` for a single project. On the project route the ID must agree with the path.
- `tag` matches one normalized technology name. Use the named `category` and `sensitivity` values below. Omit `hasEvidence` for all entries or pass `true` or `false` to filter by reference presence.
- `sort` accepts `newest` (default), `oldest`, `longest` and `shortest`. Duration ties use work date and every order ends with entry ID for stable paging.

Try `GET /api/entries?q=date%20coverage&from=2026-03-01&to=2026-03-31&tag=C%23&category=Testing&sensitivity=Private&hasEvidence=false&sort=longest&page=1&pageSize=10`.

Replace the project ID below with one of your own non-archived project IDs. The five required fields are projectId, workDate, title, description and minutesSpent.

```json
{
  "projectId": "<project UUID>",
  "workDate": "2026-03-02",
  "title": "Review validation rules",
  "description": "Verified date boundaries and updated tests.",
  "minutesSpent": 45,
  "category": "Testing",
  "tags": ["C#", "PostgreSQL"]
}
```

- Multiple entries may share a date. Use YYYY-MM-DD and 1–1440 whole minutes per entry. The server assigns ownership and UTC timestamps. Date filters reject reversed ranges.
- Optional fields include outcome, impact, blockers, learnings, nextSteps, category, sensitivity and tags. Sensitivity defaults to Private. ShareableSanitized is a classification with the same access controls. PUT resets omitted optional fields and clears omitted tag links.
- Category can be Development, BugFix, Testing, CodeReview, Research, Documentation, Meeting, Training, Deployment or Other.
- Whitespace and case differences reuse the first saved tag spelling. New tags and the entry save together. Use `EntryLimits` in the API settings to tune validation and restart to apply. Database column sizes bound these settings.
- Expect 400 for invalid input or missing CSRF, 401 for missing authentication, 404 for unknown or inaccessible projects and entries, and 409 for attempts to attach entries to archived projects or delete a linked project. Editing existing history on the same archived project is allowed.

## This Windows checkout

Use PowerShell 7 at the repository root. No PowerShell script files are required. This checkout already has a migrated native PostgreSQL 18 cluster at 127.0.0.1 port 55434. Vite uses port 5174 and proxies to 5280. The Scalar walkthrough uses 5281. Leave other applications and database stores alone.

Check the server after reboot. If the login page loads but signing in fails, check [API health](http://127.0.0.1:5174/api/health). A 503 can mean the native PostgreSQL cluster is stopped. An anonymous 401 from `/api/auth/me` is expected while signed out. Only run the start command when this cluster is stopped and 55434 is free.

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'OpsBunker/dev18'
pg_ctl -D "$folder/data" status
# Only if stopped and the port is free
pg_ctl -D "$folder/data" -l "$folder/server.log" -w start
```

### Verify the native cluster

Use a fresh terminal for maintenance. Run this check before backups and reviewed migrations. Stop on any error. It verifies the database, administrator, cluster name, directory, port and restricted application role.

```powershell
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'OpsBunker/dev18'
[xml]$project = Get-Content -LiteralPath "server/OpsBunker.API/OpsBunker.API.csproj" -Raw
$id = $project.Project.PropertyGroup.UserSecretsId
$settings = Get-Content -LiteralPath (Join-Path $env:APPDATA "Microsoft/UserSecrets/$id/secrets.json") -Raw | ConvertFrom-Json
$protected = ConvertTo-SecureString -String $settings.NativePostgres.AdminPasswordDpapi
$env:PGPASSWORD = [Net.NetworkCredential]::new('', $protected).Password
try {
    $target = @('-X','-w','-h','127.0.0.1','-p','55434','-U','opsbunker_admin','-d','opsbunker_db','-v','ON_ERROR_STOP=1','-At')
    $identity = psql @target -c "SELECT current_database(),current_user,current_setting('cluster_name'),inet_server_port(),current_setting('data_directory'),rolsuper FROM pg_roles WHERE rolname='opsbunker_app'"
    if ($LASTEXITCODE -ne 0 -or $identity.Replace('\','/') -ne "opsbunker_db|opsbunker_admin|opsbunker_db|55434|$($folder.Replace('\','/'))/data|f") { throw 'Unexpected database identity.' }
    Write-Output 'Verified the private OpsBunker development cluster and restricted app role.'
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
```

## Check and initialize the production owner

Use a fresh, private PowerShell window in the repository root. Verify the OpsBunker project and branch in Neon and choose the **direct** endpoint with pooling off. The database must already be migrated and the restricted application role provisioned. This command never migrates or grants permissions.

```powershell
Set-Location server/OpsBunker.API
dotnet build -c Release
if ($LASTEXITCODE) { throw 'Build failed' }
$env:DOTNET_ENVIRONMENT = 'Production'
$env:ASPNETCORE_ENVIRONMENT = 'Production'
dotnet bin/Release/net10.0/OpsBunker.API.dll owner check --prompt
```

Enter the direct hostname alone twice, then the database password for `opsbunker_app` set on that branch. All prompts hide input. If `OwnerInit__ExpectedHost` is already configured, it supplies the second hostname for comparison. The prompt builds an in-memory connection for `opsbunker_prod` on port 5432 using VerifyFull. It avoids entering the password in a command, file or shell variable. The existing non-prompt mode still requires `ConnectionStrings__OpsBunker` and `OwnerInit__ExpectedHost` for Production.

`owner check` runs read-only checks for database identity, role, schema, required tables, owner constraint, table grants and owner presence. If it reports an existing owner, stop. Only when it reports **Ready for owner init** run the following from the same directory.

```powershell
dotnet bin/Release/net10.0/OpsBunker.API.dll owner init --prompt
```

Repeat the database prompts. Then enter your new OpsBunker login email and a separate unique passphrase twice. Close this terminal when done. To verify creation or resolve an interrupted write, repeat the read-only check. Never insert an Identity user manually.

On failure, share only the sanitized `Owner [...]` lines. The CLI retries selected transient connection failures up to twice before verification. It never retries owner writes. A `28P01` means PostgreSQL rejected the database role password. Verify the role and branch before changing anything. A `TLS_FAILED` calls for checking the direct hostname, local clock and certificate trust. Keep certificate verification enabled. For a `[target]` failure, verify the database, role permissions and applied migrations before proceeding.

## Create your owner once

Use a private, interactive terminal. Do not pipe credentials, put them in arguments or use a recorded terminal. Use a unique development-only passphrase.

```powershell
dotnet run --project server/OpsBunker.API -c Release --no-build -- owner init
```

Enter the email, then the passphrase twice, pressing Enter after each. All three inputs are hidden. Development and Production accept 6–128 characters without character-class requirements. Whitespace-only passwords are rejected. Use a long unique passphrase. Six characters falls below the [NIST single-factor minimum](https://pages.nist.gov/800-63-4/sp800-63b.html). Existing passwords are unchanged. Escape cancels. The command does not start HTTP. It checks for an existing account before prompting. A database check constraint and unique index enforce the one-owner limit even during concurrent creation. A second run must fail. There is no registration or password-reset endpoint.

## Configuration

The checked-in **server/OpsBunker.API/appsettings.json** contains public defaults only. The Windows development installation keeps the following three local sections in .NET User Secrets. The original Windows account protects these passwords with DPAPI. Treat the local store as sensitive and keep it out of source control.

| Setting | Purpose |
| --- | --- |
| `ConnectionStrings.OpsBunker` | Native application connection with visible host, database, user and port. The password starts with `dpapi:`. |
| `NativePostgres.AdminPasswordDpapi` | Windows-encrypted administrator credential for local maintenance only. |
| `Compose.OPSBUNKER_PASSWORD` and `Compose.APP_PASSWORD` | Separate encrypted credentials for the optional Compose setup. |
| `EntryLimits`, `Identity`, `Serilog` | Validation limits, password and lockout rules, logging levels. |

The published API includes public Identity, EntryLimits and Serilog defaults. Development settings and local credentials stay outside the published files. Owner passwords remain Identity hashes.

Environment overrides such as `ConnectionStrings__OpsBunker` take priority. Production uses its own host secrets. The development UserSecretsId is already set in the API project. Use the local secrets editor for `ConnectionStrings:OpsBunker`. Never paste credentials into shell arguments or build logs.

## Structured logging

Serilog.AspNetCore 10.0.0 supplies the ASP.NET Core `ILogger<T>` provider, request middleware and console and file sinks. The API writes one JSON object per line to the console in every environment. Production uses console only. Keep sink registration in code so both outputs use the same restricted JSON formatter.

- `Serilog.MinimumLevel` in the existing API `appsettings.json` sets Information for the application and Warning for Microsoft, ASP.NET Core, EF Core and Npgsql. For temporary diagnostics change the `OpsBunker.API` override in `appsettings.Development.json` to `Debug`. Keep framework levels at Warning.
- Local files default to off. In Development set `Serilog.LocalFileEnabled` to `true` in `appsettings.Development.json` or set `$env:Serilog__LocalFileEnabled = 'true'` before starting the process. The sink rolls daily under `server/OpsBunker.API/logs/opsbunker-YYYYMMDD.log`. Retention is capped at seven files and seven days, evaluated when a file opens or rolls. There is no background cleanup while the API is offline. Keep the folder private and outside cloud sync. Restart after changing options.
- The startup `Listening` event reports numeric server bindings. Request events include `serverIp` and `serverPort` from the API socket. In local development, Vite on 5174 forwards to `127.0.0.1:5280`. Client IPs, forwarding headers and the Host header are excluded.
- Request events contain the HTTP method, route template or `unmatched`, status, elapsed milliseconds, trace ID and outcome. Match the trace ID with ProblemDetails. The outer logger records the final status once for handled conflicts and unexpected failures. Login rejection, throttling and service outages have distinct outcomes. Framework diagnostics use categories and numeric event IDs when available.
- Never log arbitrary values, scopes, raw paths, query strings, headers, cookies, tokens, bodies, SQL, credentials, private work or evidence URLs. The formatter omits free text and exception details. Add only reviewed, fixed event names and safe fields. Keep proxy and hosting access logs equally restricted.

To check manually, run the API on an available loopback port as below. Request `/api/auth/me?q=synthetic-check` anonymously. Look for a 401 event with route `api/auth/me` and no query text. Stop your own test instance with Ctrl+C and check the shutdown event. Remove the temporary override with `Remove-Item Env:Serilog__LocalFileEnabled -ErrorAction SilentlyContinue`.

## Run the API and test with Scalar

```powershell
dotnet run --project server/OpsBunker.API -c Release --no-build -- --urls http://127.0.0.1:5281
```

Use a fresh private browser window at [Scalar](http://127.0.0.1:5281/scalar/v1). Select the operation, open Test Request and send it directly to the same origin. Keep this tab throughout. Use the browser client, no external proxy, syncing, shared collections or saved credentials. The JSON editor can display the password in plain text. Close the private window when done.

1. Send GET /api/auth/me. Expect 401 without a redirect.
2. Send GET /api/auth/csrf. Copy just the requestToken value. The browser keeps the separate HttpOnly cookie.
3. Send POST /api/auth/login. Set the required X-CSRF-TOKEN header to that value. Choose application/json and replace both placeholders locally.

```json
{
  "email": "<your owner email>",
  "password": "<your development passphrase>"
}
```

4. Expect 200 with id and email. GET /api/auth/me must return the same values. The browser handles the session cookie automatically.
5. Send GET /api/auth/csrf **again** after signing in. The previous token belongs to the anonymous identity.
6. Send POST /api/auth/logout with the new X-CSRF-TOKEN and no body. Expect 204. Logout rotates the security stamp and invalidates all owner sessions. GET /api/auth/me must return 401. Fetch a fresh token before signing in again.

Missing or invalid CSRF gives 400. Failed, unknown and locked sign-ins give the same 401 message. Policy denial gives 403. Login allows 10 requests per IP per minute. Other auth routes share a 120-per-minute IP limit. Excess requests return 429. Five failed passwords lock the owner for 15 minutes. The nonpersistent HttpOnly SameSite=Lax session has a sliding 30-minute idle timeout. Use HTTPS in production with protected persistent Data Protection keys, Secure host-only cookies and private database configuration. Development Scalar and [OpenAPI](http://127.0.0.1:5281/openapi/v1.json) are disabled outside Development. Do not deploy this local configuration.

## Continuous integration

[CI](.github/workflows/ci.yml) runs on pushes to `main` and `develop` and pull requests targeting either branch. Once the workflow is on the default branch, use **Actions → CI → Run workflow** for a manual check.

Both jobs run independently on GitHub-hosted Ubuntu runners. The workflow has read-only repository access, uses official actions and requires no repository secrets. It has no deployment step.

| Job | Checks |
| --- | --- |
| Backend CI | Uses .NET 10, restores locked API packages, builds the API in Release mode and verifies the combined Docker image without publishing it. |
| Frontend CI | Uses Node.js 24 LTS, caches npm downloads by `client/package-lock.json`, runs `npm ci`, lints TypeScript and TSX with zero warnings allowed, runs the npm test script when present, then type-checks and builds with Vite. |

The current checkout ignores the local xUnit project. CI verifies the API project and the root Docker build. Run the [restore tests](#verify-the-restore-command-locally) locally. They provision their own disposable PostgreSQL instance. Never point them at a persistent database.

There is currently no client `test` script. The Playwright helper files depend on a separate disposable owner fixture. The workflow will run an npm test script automatically once configured and will fail if that script fails.

### Run builds and tests locally

Use the .NET 10 SDK and Node.js 24 LTS. The solution commands require the local test project and the [restore test prerequisites](#verify-the-restore-command-locally). Start each block at the repository root. Run the client block away from a running Vite workspace because `npm ci` replaces `node_modules`.

```powershell
Set-Location server
dotnet restore OpsBunker.slnx --locked-mode
dotnet build OpsBunker.slnx -c Release --no-restore
dotnet test OpsBunker.slnx -c Release --no-build --logger "trx;LogFileName=backend.trx" --results-directory TestResults
```

```powershell
Set-Location client
npm.cmd ci
npm.cmd run lint
npm.cmd test --if-present
npm.cmd run build
```

The build runs `npm run typecheck` (`tsc --noEmit`) before Vite. Inspect `server/TestResults/backend.trx` for local backend results.

## Fresh native development setup only

Skip this entire section on the existing machine. For a new Windows installation use PostgreSQL 18 tools, an unused port 55434, an empty user-only folder under `%LOCALAPPDATA%\OpsBunker` and two unique generated passwords. Keep them in a private password manager during setup.

1. Create user-only subfolders `dev18` and `Development`. Set `$folder = Join-Path $env:LOCALAPPDATA 'OpsBunker/dev18'`. Run `initdb -D "$folder/data" -U opsbunker_admin -W -A scram-sha-256 --locale=C -E UTF8` and enter the admin password at the prompt.
2. Set `listen_addresses = '127.0.0.1'`, `port = 55434`, `cluster_name = 'opsbunker_db'`, `shared_buffers = '32MB'` and `log_min_error_statement = 'panic'` on separate lines in the new cluster's postgresql.conf. Start it as described above.
3. Connect with `psql -X -h 127.0.0.1 -p 55434 -U opsbunker_admin -d postgres -W`. Verify the cluster directory and port before running the following commands. Use a 64-character random hex password for the application role. Enter it at the application role prompt.

```sql
CREATE DATABASE opsbunker_db;
CREATE ROLE opsbunker_app LOGIN;
\password opsbunker_app
REVOKE CONNECT ON DATABASE opsbunker_db FROM PUBLIC;
GRANT CONNECT ON DATABASE opsbunker_db TO opsbunker_app;
```

4. Supply your application connection through User Secrets as described above. Keep the administrator password in the private password manager. The existing machine's DPAPI values only work for the account that protected them.

### Reviewed native migrations

Build Release first. Review the generated migration and SQL. Back up an existing database before any migration. Run the **Verify the native cluster** block in the same dedicated terminal immediately before continuing. Never grant admin privileges to the runtime role.

```powershell
try {
    $env:PGPASSWORD = [Net.NetworkCredential]::new('', $protected).Password
    $env:ConnectionStrings__OpsBunker = "Host=127.0.0.1;Port=55434;Database=opsbunker_db;Username=opsbunker_admin;Password=$env:PGPASSWORD"
    dotnet ef database update -p server/OpsBunker.API -c OpsBunkerDbContext --configuration Release --no-build
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed.' }
    @'
GRANT SELECT ON "AspNetUsers", "AspNetUserClaims", "AspNetUserRoles", "AspNetRoles", "AspNetRoleClaims", "AspNetUserLogins", "AspNetUserTokens" TO opsbunker_app;
GRANT INSERT, UPDATE ON "AspNetUsers" TO opsbunker_app;
GRANT SELECT, INSERT, UPDATE ON "UserSettings" TO opsbunker_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Projects", "WorkEntries" TO opsbunker_app;
GRANT SELECT, INSERT ON "Tags" TO opsbunker_app;
GRANT SELECT, INSERT, DELETE ON "WorkEntryTags" TO opsbunker_app;
GRANT SELECT, INSERT, DELETE ON "EvidenceReferences" TO opsbunker_app;
SELECT "MigrationId" FROM "__EFMigrationsHistory";
'@ | psql @target
    if ($LASTEXITCODE -ne 0) { throw 'Check permissions.' }
} finally {
    Remove-Item Env:PGPASSWORD,Env:ConnectionStrings__OpsBunker -ErrorAction SilentlyContinue
}
```

## Private JSON backup and restore

### Create and store a backup

1. Sign in and open **Settings**. Choose **Private JSON**, **All projects** and **All dates**. Confirm the scope and download. The equivalent authenticated request is `GET /api/export?format=json` without filters. A complete file has `schemaVersion: 1` and `scope.isFullBackup: true`.
2. Save directly to a private encrypted volume. Avoid source control, shared folders, synchronized Desktop folders and unencrypted Downloads. JSON is plaintext. Keep the encryption key or recovery passphrase separately in a secure password manager.
3. Back up weekly and before major changes. Keep multiple dated copies including an offline encrypted copy. Validate each new copy and periodically rehearse recovery on a separate machine. Retain the previous good backup until you have verified the replacement. See [CISA's backup guidance](https://www.cisa.gov/sites/default/files/2025-03/StopRansomware-Guide%20508.pdf#page=5).

### Validate without writing

From the repository root in PowerShell, substitute your actual private file path. Use a trusted file only. Keep the existing connection configuration private. No API or Vite process is needed.

```powershell
$backup = Read-Host 'Full path to your private JSON backup'
dotnet build server/OpsBunker.API -c Release
if ($LASTEXITCODE) { throw 'Build failed' }
dotnet run --project server/OpsBunker.API -c Release --no-build -- restore --dry-run "$backup"
if ($LASTEXITCODE) { throw 'Validation failed. Do not apply this file.' }
```

The command verifies the target **before reading the file**. It requires the Development launch profile, loopback `127.0.0.1`, database `opsbunker_db`, role `opsbunker_app` and either the native cluster on 55434 or the configured Compose mapping 5434 to 5432. It checks the live database, role, server port, native cluster name, schema markers and the single owner. Production and arbitrary database targets are refused. Testing accepts only a separate `opsbunker_test` cluster on 55435.

Dry-run uses a read-only transaction. It validates the schema, supported enum names, required fields, dates, timestamps, current text limits, IDs, duplicate keys and records, normalized names, relationships and reference URLs. It prints the export time and record counts. You can validate on your populated source database. A valid backup can still report **Applying here is blocked**. Dry-run does not test write privileges or guarantee that a future transaction will succeed.

### Restore into an empty workspace

1. Use an independently provisioned local OpsBunker installation with current migrations and [one initialized owner](#create-your-owner-once). Keep the source intact. **Never clear a working installation to make a restore fit.** The destination must have zero projects, entries, tags, links and evidence references. Even unused tags block the operation.
2. Confirm the destination using [the native cluster check](#verify-the-native-cluster) for native PostgreSQL, then repeat the dry-run there. Keep other writers offline during recovery. Review the target, timestamp and counts.
3. The documented PostgreSQL 17/18 runtime grants need temporary additions for exclusive writer coordination. As the administrator of the **verified recovery database only**, record existing grants. For the baseline grants documented here, run the following SQL in that database. Keep the CLI on its restricted application role. See [PostgreSQL table lock privileges](https://www.postgresql.org/docs/18/sql-lock.html).

```sql
GRANT MAINTAIN ON public."Tags", public."WorkEntryTags", public."EvidenceReferences" TO opsbunker_app;
```

4. Use an interactive terminal. The apply command validates again, holds the validated data in memory and asks you to type **RESTORE opsbunker_db** exactly. Press Enter to cancel. Redirected input or output cannot confirm a write.

```powershell
dotnet run --project server/OpsBunker.API -c Release --no-build -- restore --apply "$backup"
```

5. After confirmation, the CLI locks all affected tables without waiting, rechecks the owner and emptiness, inserts records, rebuilds tag search text, verifies IDs and relationships and commits one transaction. Any failed validation or uncommitted transaction leaves no partial import. If the connection drops during commit, check the destination before retrying. No delete, merge, overwrite or force option exists.
6. **After success, cancellation or failure**, remove only the permissions added in step 3. For the documented baseline use the SQL below on the same verified target.

```sql
REVOKE MAINTAIN ON public."Tags", public."WorkEntryTags", public."EvidenceReferences" FROM opsbunker_app;
```

7. Sign in as the destination owner. Compare counts, project and tag links, private entries and evidence references with the source. Search for a known tag and generate a fresh full export for comparison. A new export timestamp is expected.

### Version 1 limits

- Only complete UTF-8 JSON exports up to 32 MiB are accepted. Filtered JSON, Markdown, PostgreSQL dumps and unsupported schema versions are rejected. The command has no HTTP endpoint.
- IDs, relationships and saved UTC timestamps are preserved. The file contains no owner identity or proof of origin. The command assigns all records to the destination's existing owner. Time zone, theme and optional working days are validated as informational preferences. Older version 1 files may omit working days. The destination account, password, sessions and saved preferences remain unchanged.
- No password hashes, credentials, application configuration or authentication keys are imported. Recognizable credentials in text are rejected, but free-text screening cannot prove a file is safe. The format has no built-in encryption or signature.
- Evidence includes metadata only. URLs are never fetched. There are no attachment bytes or external resources in this format. If file storage is enabled later, it will need its own encrypted backup and recovery procedure.

### Verify the restore command locally

The local xUnit project requires PostgreSQL 18 tools (`initdb`, `pg_ctl`) on PATH and a free loopback port 55435. Check listeners, port exclusions and Docker mappings first. Leave occupied ports alone. The fixture generates random credentials, verifies its temporary data directory and cluster before schema setup, runs synthetic restore and rollback checks, then stops only its own instance. It never uses local application settings for database access.

```powershell
dotnet test server/OpsBunker.Tests -c Release --filter "FullyQualifiedName~BackupTests|FullyQualifiedName~RestoreIntegrationTests"
```

## Native database backup

In the same dedicated PowerShell session after verifying the native cluster, keep backups on encrypted private storage. Only use the following for the native OpsBunker cluster.

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'OpsBunker/dev18'
$archive = Join-Path $folder "$(Get-Date -Format yyyyMMdd-HHmmss).dump"
try {
    $env:PGPASSWORD = [Net.NetworkCredential]::new('', $protected).Password
    pg_dump -h 127.0.0.1 -p 55434 -U opsbunker_admin -Fc -f $archive opsbunker_db
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
```

Check the archive with pg_restore --list. Restore only into a separately verified empty recovery database with pg_restore --exit-on-error --single-transaction --no-owner --no-acl and explicit host, port, user and database. Compare schema and counts before use. This database dump contains sensitive Identity data. It is not an application export.

## Frontend and Compose

If both services are already running, open [Sign in](http://127.0.0.1:5174/login). Otherwise, after initializing the owner, start the API on its default port with `dotnet run --project server/OpsBunker.API -c Release --no-build`. From client in a second terminal, run `npm.cmd ci` once and `npm.cmd run dev`. Leave unrelated listeners alone.

The client sends relative /api requests via Vite. It checks /api/auth/me before showing the dashboard. Sign in, reload to verify the session, then use Profile menu → Sign out. Opening /dashboard again should redirect to /login. Theme choice persists across sessions. Sign-out revokes all sessions for this owner.

The design-only preview.mjs script uses a synthetic profile for screenshots.

The Compose definition remains a separate local option on 5434. Its two input variables match the keys under `Compose` in the local .NET User Secrets store. For later use on Windows, strip each `dpapi:` prefix, decrypt with `ConvertTo-SecureString` and supply the values only in that process environment. Clear both variables when done. A fresh optional Compose setup needs distinct generated credentials. Neither value is needed for the native installation. Its network creation stalled on this machine. Do not switch the active development connection to it or mix the two database stores. The Docker initialization script alone does not provision the migrated Identity schema. Follow AGENTS.md before any Docker work. Never tear down, prune, restart Docker Desktop or alter unrelated resources.
