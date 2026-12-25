<p align="center">
  <img alt=".NET 10" src="https://img.shields.io/badge/.NET-10-512BD4?style=for-the-badge&logo=dotnet&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?style=for-the-badge&logo=react&logoColor=white">
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-336791?style=for-the-badge&logo=postgresql&logoColor=white">
  <br>
  <img alt="Docker" src="https://img.shields.io/badge/Docker-126BC5?style=for-the-badge&logo=docker&logoColor=white">
  <img alt="Render" src="https://img.shields.io/badge/Render-17171C?style=for-the-badge&logo=render&logoColor=white">
  <img alt="Neon" src="https://img.shields.io/badge/Neon-11584B?style=for-the-badge">
  <img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub-Actions-1F5B97?style=for-the-badge&logo=githubactions&logoColor=white">
</p>

# 🗂️ OpsBunker — Private Work Journal & Project Reports

Record what you worked on, link the evidence you’re allowed to keep and turn daily notes into a weekly or monthly report.

<p align="center">
  <strong><a href="https://opsbunker.onrender.com">Live Application</a></strong> · <strong><a href="design/screenshots/desktop.png">Dashboard Preview</a></strong> · <strong><a href="design/screenshots/login-mobile.png">Mobile Sign-In</a></strong>
</p>

## 🧠 Project Overview

By Friday, a calendar can tell you when a review happened. It rarely tells you which issue the review uncovered, how you resolved it or where to find the pull request. OpsBunker keeps those details with the time spent on each task.

OpsBunker is a single-owner journal for documenting internship work across projects. Each report links back to the entries behind it, so you can check the wording and the totals before sharing anything. The deployed workspace is **owner-only**. There’s no public registration or shared demo account.

![OpsBunker dashboard design showing weekly activity, technology usage and recent work entries](design/screenshots/desktop.png)

*Dashboard design preview with synthetic data. A new workspace starts empty.*

## ✨ Features

| Workspace | What you can do |
|---|---|
| **Projects** | Track a project from planning through completion. Archive it to keep its history while removing it from quick entry. |
| **Work entries** | Log several tasks on the same day. Add time, category and technology tags, then expand the fields for outcomes, impact, blockers, learnings and next steps. |
| **Evidence** | Record a permitted pull request, commit, ticket or document reference. The app displays links as text and never fetches the destination. File uploads are disabled. |
| **Search** | Press **Ctrl+K** or **Cmd+K** to find entries, projects and actions. Combine text with dates, project, technology, category, sensitivity and evidence filters. |
| **Dashboard** | Compare daily activity across weeks, inspect time by project and see which entries have supporting evidence. |
| **Reports** | Review a Monday–Sunday week, a calendar month or a custom date range. Expand a project to trace its time back to individual tasks. |
| **Settings** | Change your display name, theme, time zone, working days and password. New accounts start in Asia/Kolkata with a Monday–Friday schedule. |

## 📊 From Work Entry to Report

Suppose you spend **45 minutes** testing a fix, tag the entry with **C#** and **PostgreSQL**, and attach two approved references. The report counts 45 minutes, one use of each technology and two references. The dashboard counts **one entry with evidence** when calculating coverage.

The [report query](server/OpsBunker.API/Features/Reports/ReportService.cs) keeps one row per entry. The [calculator](server/OpsBunker.API/Features/Reports/ReportCalculator.cs) includes an entry under accomplishments only when you recorded an outcome or impact. Editing the source changes the next report.

| Action | What leaves the workspace |
|---|---|
| **Copy report** | Plain text that can include private titles and notes. Review it before pasting it anywhere. |
| **Markdown export** | Only entries marked **Shareable sanitized**, grouped by project and date. Optional evidence includes labels and eligible identifiers. URLs and reference descriptions stay out. |
| **JSON export** | A versioned, private copy of projects, entries, tags, relationships, references and supported preferences. Select **All projects** and **All dates** for a full backup. |

Entries default to **Private**. Marking one as shareable is a decision you make. Always review the text, project names and tags against your organization’s policy.

## 🏗️ System Architecture

```mermaid
flowchart TB
    browser["Owner's browser"]
    subgraph render["Render · One Docker web service"]
        host["ASP.NET Core 10"]
        web["React application in wwwroot"]
        api["API controllers and feature services"]
        host -->|Page and asset requests| web
        host -->|/api requests| api
    end
    db[("Neon PostgreSQL")]
    browser -->|HTTPS| host
    api -->|EF Core and Npgsql over TLS| db
```

The backend groups controllers, services and request contracts [by feature](server/OpsBunker.API/Features) in one API project. The [Dockerfile](Dockerfile) builds React with Vite and publishes the API in Release mode. ASP.NET Core serves both from one origin, so the browser can use relative `/api` paths and a host-only session cookie. During development, the [Vite proxy](client/vite.config.js) preserves the same request paths.

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Interface | React 19, TypeScript, React Router, Vite | Workspace navigation, forms and production assets |
| Design | Tailwind CSS 4, shadcn/ui, Lucide, Recharts, Sonner | Shared UI components, charts and notifications |
| Backend | ASP.NET Core 10, Identity, Serilog | Controllers, owner sessions and structured logging |
| Persistence | Entity Framework Core 10, Npgsql, PostgreSQL | Relational data, migrations and full-text search |
| API documentation | OpenAPI, Scalar | Interactive API exploration in Development |
| Delivery | GitHub Actions, Docker, Render, Neon | Independent CI checks, application hosting and managed PostgreSQL |

## 🔐 Security and Authentication

- **One owner.** The [owner CLI](server/OpsBunker.API/Features/Auth/OwnerCommand.cs) verifies the database before account creation. A check constraint and unique index enforce one owner even if two initializers run concurrently.
- **Sessions.** ASP.NET Core Identity issues an HttpOnly, SameSite=Lax cookie with a sliding 30-minute timeout. Production cookies use Secure and the `__Host-` prefix. Sign-out invalidates all owner sessions.
- **Request protection.** The [API client](client/src/lib/api.ts) sends the antiforgery token in `X-CSRF-TOKEN` for writes. The API rate-limits sign-in, applies account lockout and checks ownership on protected resources.
- **Confidentiality.** [Serilog’s formatter](server/OpsBunker.API/Configuration/SafeLogFormatter.cs) records route templates, status, timing and trace IDs. Request bodies, raw queries, cookies and exception text stay out of application logs. Search terms can remain in browser history.

## 🗄️ Database and Persistence

A project owns its work entries. Each entry can have several evidence references and share technology tags with other entries through `WorkEntryTags`. PostgreSQL blocks deletion of a project that still has entries. Deleting an entry removes its references and tag links while keeping reusable tags.

- **Time accounting** uses calendar work dates, whole minutes and UTC audit timestamps. The owner’s time zone determines today. Working days affect schedule indicators, and time logged on a day off still counts.
- **Search** uses a [stored PostgreSQL search vector and GIN index](server/OpsBunker.API/Data/Migrations/20261221075709_AddEntrySearch.cs) across titles, descriptions, outcomes, impact, learnings and tags. The query and index normalize `C#` and `C++` separately.

<details>
<summary><strong>Validate and restore a private JSON backup</strong></summary>

Download an unfiltered JSON export from **Settings** or **Reports**. Store it on encrypted private storage. The file is plaintext and unsigned. The [restore CLI](server/OpsBunker.API/Features/Backup/RestoreCommand.cs) accepts complete version 1 backups up to 32 MiB and refuses production targets. There is no HTTP restore endpoint.

From the repository root, validate a trusted file against a configured local OpsBunker database with one owner.

```powershell
$backup = Read-Host 'Full path to the private JSON backup'
dotnet run --project server/OpsBunker.API -- restore --dry-run "$backup"
```

A valid file can still be blocked on a populated target. Use a separate, verified **empty** local workspace for recovery. Repeat the dry run there and review the counts. Keep other writers offline.

For the local grants below, temporarily grant `MAINTAIN` on `"Tags"`, `"WorkEntryTags"` and `"EvidenceReferences"` to `opsbunker_app` on the recovery database for table locking. Run `dotnet run --project server/OpsBunker.API -- restore --apply "$backup"` and confirm `RESTORE opsbunker_db` only after verifying the destination. Remove the temporary grants even if you cancel.

The command rechecks the owner and empty tables under lock, then restores the records and links in one transaction. The destination keeps its account, credentials and preferences. Compare counts and sample entries before resuming work.

</details>

## 📁 Project Structure

```text
OpsBunker/
├── client/src/
│   ├── auth/                    Sign-in and session state
│   ├── components/ui/           Shared shadcn/ui components
│   ├── lib/                     API client and utilities
│   ├── reports/                 Period controls and report views
│   ├── export/                  Export options and downloads
│   └── settings/                Preferences and password changes
├── server/OpsBunker.API/
│   ├── Configuration/           Hosting and structured logging
│   ├── Data/                    DbContext and EF Core migrations
│   ├── Features/                Controllers, services, contracts and CLI commands
│   └── Program.cs               Service registration and HTTP pipeline
├── compose.yaml                 Local PostgreSQL with a dedicated volume
├── init.sql                     Local application role initialization
├── Dockerfile                   Combined React and ASP.NET Core image
├── render.yaml                  Render service definition
└── .github/workflows/ci.yml     Frontend and backend checks
```

## ⚙️ Local Development Setup

Use PowerShell 7.2+, Git, the .NET 10 SDK, `dotnet-ef` 10, Node.js 24 with npm and Docker Compose v2. These steps are for a **fresh local installation**. PostgreSQL runs in Docker. The API and Vite run on the host.

If you already use the native OpsBunker cluster on port `55434`, keep its existing User Secrets and skip database provisioning. For a migrated workspace with an owner, go straight to starting the API and frontend.

### 1. Clone and start PostgreSQL

Start in a fresh terminal without production overrides and keep it open through step 3. Check that ports `5434`, `5280` and `5174` are free, including Docker mappings and reserved ports. Use two distinct, locally generated passwords saved in a password manager.

```powershell
git clone https://github.com/Praveen16-afk/OpsBunker.git
cd OpsBunker
$api = 'server/OpsBunker.API'
$compose = @('compose', '-p', 'opsbunker', '-f', 'compose.yaml')
$env:OPSBUNKER_PASSWORD = Read-Host 'Local PostgreSQL administrator password' -MaskInput
$env:APP_PASSWORD = Read-Host 'Local application role password' -MaskInput
docker @compose up -d --wait postgres
docker @compose port postgres 5432
```

Verify the mapping is `127.0.0.1:5434`. The [initialization script](init.sql) creates the restricted application role only on an empty volume. Changing the environment variables later won’t rotate existing passwords.

### 2. Configure the API and apply the schema

Store the application connection in .NET User Secrets, then generate the migration SQL for review. The administrator password stays out of the API configuration.

```powershell
$db = [System.Data.Common.DbConnectionStringBuilder]::new()
$db['Host'] = '127.0.0.1'
$db['Port'] = 5434
$db['Database'] = 'opsbunker_db'
$db['Username'] = 'opsbunker_app'
$db['Password'] = $env:APP_PASSWORD
@{ 'ConnectionStrings:OpsBunker' = $db.ConnectionString } |
    ConvertTo-Json | dotnet user-secrets set --project $api
if ($LASTEXITCODE) { throw 'Local configuration failed' }

dotnet restore $api --locked-mode
if ($LASTEXITCODE) { throw 'Restore failed' }
dotnet build $api -c Release --no-restore
if ($LASTEXITCODE) { throw 'API build failed' }
$sql = dotnet ef migrations script --project $api --configuration Release --no-build --no-color -- --environment Development
if ($LASTEXITCODE) { throw 'Migration script generation failed' }
$sql
```

<details>
<summary><strong>Required for a fresh database · Apply the reviewed schema and grant runtime permissions</strong></summary>

Proceed only for the new local Compose database. Verify the project, loopback mapping and database identity before applying the SQL. Back up existing databases separately before any upgrade.

```powershell
$psql = @('exec', '-T', 'postgres', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'opsbunker_db')
$target = docker @compose @psql -Atc "SELECT current_database(), current_user, count(*) FROM pg_tables WHERE schemaname = 'public'"
if ($LASTEXITCODE -or $target -ne 'opsbunker_db|postgres|0') { throw 'Unexpected or initialized database' }
$sql | docker @compose @psql
if ($LASTEXITCODE) { throw 'Migration failed' }

@'
GRANT SELECT ON "AspNetUsers", "AspNetUserClaims", "AspNetUserRoles", "AspNetRoles",
    "AspNetRoleClaims", "AspNetUserLogins", "AspNetUserTokens" TO opsbunker_app;
GRANT INSERT, UPDATE ON "AspNetUsers" TO opsbunker_app;
GRANT SELECT, INSERT, UPDATE ON "UserSettings" TO opsbunker_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Projects", "WorkEntries" TO opsbunker_app;
GRANT SELECT, INSERT ON "Tags" TO opsbunker_app;
GRANT SELECT, INSERT, DELETE ON "WorkEntryTags", "EvidenceReferences" TO opsbunker_app;
'@ | docker @compose @psql
if ($LASTEXITCODE) { throw 'Review the local role grants' }
Remove-Item Env:OPSBUNKER_PASSWORD, Env:APP_PASSWORD
Remove-Variable db
```

</details>

### 3. Initialize the owner and start the API

Run the check first. When it reports **Ready for owner init**, enter a local email and a separate, unique passphrase at the hidden prompts. Skip `owner init` if an account already exists.

```powershell
dotnet run --project server/OpsBunker.API -c Release -- owner check
dotnet run --project server/OpsBunker.API -c Release --no-build -- owner init
dotnet run --project server/OpsBunker.API -c Release --no-build
```

[Database readiness](http://127.0.0.1:5280/api/health/ready) · [Scalar](http://127.0.0.1:5280/scalar/v1) · [OpenAPI JSON](http://127.0.0.1:5280/openapi/v1.json)

In Scalar, an anonymous `GET /api/auth/me` returns `401`. For a local sign-in, get a request token from `GET /api/auth/csrf` and send it in `X-CSRF-TOKEN` with `POST /api/auth/login`. Fetch a fresh token after signing in before testing writes.

### 4. Start the frontend

Open a second terminal at the repository root.

```powershell
cd client
npm ci
npm run dev
```

Sign in at [127.0.0.1:5174](http://127.0.0.1:5174/login). Create a project, log a task through **Quick entry** and open **Reports** to check the week’s total. Use synthetic data locally.

## 🔄 Continuous Integration

[![OpsBunker CI on main](https://img.shields.io/github/actions/workflow/status/Praveen16-afk/OpsBunker/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=Main%20CI)](https://github.com/Praveen16-afk/OpsBunker/actions/workflows/ci.yml)

[GitHub Actions](.github/workflows/ci.yml) runs two independent Ubuntu jobs on pushes and pull requests targeting `main` or `develop`. The workflow also supports manual runs.

- **Frontend CI** runs `npm ci`, ESLint, TypeScript checks and the Vite production build. The optional npm test step has no test script configured.
- **Backend CI** restores locked NuGet dependencies, builds the API in Release mode and verifies the combined Docker image without publishing it. The xUnit project is local-only, so CI targets the API project directly.

## ☁️ Render Deployment

The [live application](https://opsbunker.onrender.com) runs as a non-root Docker service on Render with Neon PostgreSQL. The [Render Blueprint](render.yaml) tracks `main` and deploys after checks pass.

| Production concern | Implementation |
|---|---|
| Routing | Render terminates HTTPS. The [ingress middleware](server/OpsBunker.API/Configuration/RenderHosting.cs) checks the public hostname. ASP.NET Core serves React routes separately from API endpoints. |
| Health | `/api/health/live` checks the process without querying the database. `/api/health/ready` checks PostgreSQL connectivity. |
| Database | Render supplies `ConnectionStrings__OpsBunker` privately. Npgsql verifies the database certificate and hostname with `VerifyFull`. Schema migrations are a separate, reviewed operation. |
| Session continuity | ASP.NET Core persists its Data Protection key ring in PostgreSQL. The stable `DataProtection__Certificate` secret protects the keys across container replacements. |
| Diagnostics | Production logs go to the console. Scalar and OpenAPI are available only in Development. |

<details>
<summary><strong>Production owner verification</strong></summary>

From `server/OpsBunker.API` in a private Production terminal, run `dotnet bin/Release/net10.0/OpsBunker.API.dll owner check --prompt` after a Release build. Verify the Neon project and branch, then enter the direct hostname and restricted role password at the hidden prompts. Keep pooling off for this check.

Stop if an owner exists. For a freshly migrated installation only, run `dotnet bin/Release/net10.0/OpsBunker.API.dll owner init --prompt` after the check confirms readiness. The CLI never applies migrations or grants permissions.

</details>

## 👨‍💻 Author

**Praveen Kumar R M**

[![GitHub profile](https://img.shields.io/badge/GitHub-Praveen16--afk-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Praveen16-afk)
