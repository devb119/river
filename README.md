# The River · Poker Club Analytics

The River is a poker club ledger with public results and administrator-only editing. It uses the session worksheet as the source of truth and recalculates the standings, player records, comparisons and insights from individual results.

## Run locally

Use Node.js 22 or later and npm.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the loopback URL printed by Vite. The first visit loads the verified local seed if `history.private.json` is available. Without Supabase configured, the development server allows local edits and stores them in this browser. The application also starts with an empty ledger when the seed is absent.

The River is the default club name. Settings can change the club name, logo, theme, display unit, accounting tolerance and default date range. Profiles support initials or custom images, nicknames, per-player colours and manually recorded observations.

## Import and export

Use **Data management → Browse files** or drag a workbook, CSV or JSON backup onto the upload area. Preview the records, select the worksheet and map the date and player columns. The original workbook is recognized by the **Daily Input** worksheet and **Ngày chơi** heading. CSV dates use YYYY-MM-DD and player columns contain signed amounts. Empty cells are skipped and an explicit 0 records a break-even appearance.

Merge preserves existing records, recognizes matching session IDs and matches equivalent rows by occurrence count. An incoming ID with different results blocks the merge. Replace requires explicit confirmation. Use the complete JSON backup to preserve profile information, notes and settings. Excel and CSV carry the raw session ledger, session order, stable session IDs and source accounting metadata.

To seed local development directly from the original workbook:

```powershell
npm.cmd run import:workbook -- "C:\path\to\poker_win_loss_tracker_by_person.xlsx"
```

The command prints a reconciliation and writes the ignored `history.private.json` file at project root. The development server provides the seed only on loopback. The production bundle contains no club results. In a browser that already has a saved ledger, use Data management to restore the generated JSON when you intend to replace the saved data.

Verification details are in [Migration verification](docs/migration.md).

## Statistics

| Measure | Definition |
| --- | --- |
| Participation | Any numeric entry, including zero. A blank cell creates no result. |
| Win rate | Wins divided by wins plus losses. Undefined when every recorded result is break-even or the sample is empty. |
| Average and median | Calculated from all recorded appearances, including break-even. |
| Average winning and losing results | Mean of strictly positive or strictly negative session results, respectively. |
| Profit factor | Sum of wins divided by absolute sum of losses. With wins and zero losses, the display is infinity. With no wins or losses, the ratio is undefined. |
| Maximum drawdown | Greatest cumulative decline from a previous peak, with the initial balance set to zero. |
| Volatility | Population standard deviation across recorded results. |
| Streaks | Consecutive wins or losses in a player's own history. Break-even resets the streak and missing appearances are skipped. |
| Recent windows | Last 5, 10 or 20 recorded appearances within the selected period. The rolling chart uses only full windows. |
| Financial movement | Sum of absolute results. Measures recorded financial movement rather than buy-in or Pot size. |
| Accounting | Positive plus negative results. A row balances when the absolute difference is within the configured tolerance. Default tolerance is 0.0001. |
| Radar | Six observed measures min–max normalized to the club cohort for the selected scope. Equal values across the cohort score 50. Missing values have no score. |

Sessions sort by date, then session order, then stable ID. Date ranges are inclusive. Month-to-date and year-to-date use the device's calendar, and trailing 3- and 6-month ranges roll back from today, clamped to the final valid day of the starting month. Financial results are preserved as numeric values and rounded for display. Shared-session comparisons report whole-table outcomes for the selected players. Player observations are manual. Financial results alone cannot establish playing style or poker skill.

## Architecture

- `src/domain/` contains the raw data model, statistics, insight rules, formatting and workbook transfer.
- `src/data/` provides local persistence and the Supabase adapter.
- `src/ui/` contains Radix-backed UI primitives and Recharts visualizations.
- `src/pages/` contains React Router pages for club, profiles, comparisons, sessions, import/export and settings.
- `supabase/migrations/` defines the relational ledger, public read projection and administrator authorization.
- `scripts/` contains workbook migration and browser checks.

The insight engine consumes a player's calculated statistics and returns labeled evidence blocks. The `InsightEngine` interface can support an optional summarizer while retaining the raw statistics as its input.

## Supabase Free setup

1. In the Supabase Dashboard SQL Editor, run [001_club.sql](supabase/migrations/001_club.sql) for a new database, then run [002_public_read_admin_write.sql](supabase/migrations/002_public_read_admin_write.sql). On an existing River database, apply only migration 002.
2. In Authentication, enable the email provider and turn off public user signups and anonymous sign-ins. Under **Users**, manually add the administrator's email and password and confirm the email. Copy the user's UUID.
3. In the SQL Editor, grant the account administrator access. Substitute the real Auth UUID.

   ```sql
   insert into public.club_members (user_id, role)
   values ('<auth-user-uuid>', 'admin')
   on conflict (user_id) do update set role = excluded.role;
   ```

Guests can browse without signing in. The public RPC returns player names, nicknames, avatars, colours, session dates and individual results, and display and accounting settings. Player notes, observations, session and result notes, workbook metadata, membership records and the write revision stay private. Applying migration 002 makes the public fields immediately readable through the Supabase API. Use a separate project for test data if needed.

## Netlify Free deployment

1. Import the Git repository into Netlify. Use the directory containing `package.json` and `netlify.toml` as the base directory. The configuration builds with Node 22, runs `npm run build`, and publishes `dist`. The SPA rewrite in `public/_redirects` supports refreshing individual player and session pages.
2. Add these build environment variables in Netlify. For a local cloud-connected preview, copy `.env.example` to `.env.local` and set the same values.

   | Variable | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Supabase project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key. Existing setups can use `VITE_SUPABASE_ANON_KEY` for a legacy anon key. |
   | `VITE_ADMIN_EMAIL` | Email of the Auth user granted the admin role |

   Vite exposes these values in the browser bundle. Set the administrator password only in Supabase Auth. Keep the password and the Supabase secret or service-role key out of all frontend variables. Restart Vite after editing local environment files. For Netlify, set the build environment variables and redeploy.
3. Deploy the site and open it as a guest. Use **Admin Login** in the sidebar and enter the configured Auth user's password. If the database is empty, import the source workbook or restore the verified JSON from **Data management**. Confirm that logging out returns to read-only access and that deep links work on refresh.

The ignored local seed and source workbook stay out of the production bundle.

## Tests and browser checks

```powershell
npm.cmd test
npm.cmd run build
$env:RIVER_SOURCE_WORKBOOK = "C:\path\to\poker_win_loss_tracker_by_person.xlsx"
npm.cmd test
```

The workbook environment variable enables the baseline reconciliation test. To repeat the desktop and mobile checks, seed local development, start Vite and run:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node scripts/visual-qa.mjs
```

Screenshots are written to the ignored `.qa/` directory because they contain private financial history.

